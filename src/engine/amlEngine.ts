import type {
  AccountProfile,
  AmlRuleHit,
  CorridorStat,
  KpiMetrics,
  NetworkAnalytics,
  RiskBandBucket,
  RiskDecision,
  RiskEvaluation,
  RuleStat,
  TierStat,
  TraditionalComparison,
  Transaction,
  TransactionInput,
  VerifiedTier,
  WebhookPayload,
} from '../types/aml';
import { FEE_COMPARISON } from '../data/mockNetwork';

const SCAM_KEYWORDS = [
  'tasa especial',
  'whatsapp',
  'urgente',
  'cambio rapido',
  'cambio rápido',
  'premio',
  'dobla tu dinero',
  'garantizado',
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function deterministicLatency(input: TransactionInput): number {
  const seed =
    input.senderId.length * 13 +
    input.recipientId.length * 17 +
    Math.round(input.amountUsdc) +
    input.concept.length * 7;
  return 118 + (seed % 85);
}

export function evaluateTransaction(
  input: TransactionInput,
  accounts: AccountProfile[],
  history: Transaction[],
): RiskEvaluation {
  const accountMap = new Map(accounts.map((acc) => [acc.id, acc]));
  const sender = accountMap.get(input.senderId);
  const recipient = accountMap.get(input.recipientId);

  if (!sender || !recipient) {
    return {
      score: 12,
      rawScore: 12,
      decision: 'APPROVE_ZERO_FRICTION',
      triggeredRules: [],
      userSummary: 'Transferencia validada con parámetros estándar.',
      analystSummary: 'Sin señales de alerta en grafo sintético.',
      typologies: [],
      latencyMs: 125,
    };
  }

  const rules: AmlRuleHit[] = [];
  const typologies = new Set<string>();

  const activeHistory = history.filter(
    (tx) => tx.verificationStatus !== 'cancelled_by_user',
  );

  // Simulated Radar traffic never pollutes a real wallet's velocity/structuring history
  const senderHistory = activeHistory.filter(
    (tx) => tx.senderId === sender.id && !tx.isLiveSimTx,
  );

  const refNow = history.reduce(
    (maxTs, tx) => Math.max(maxTs, Date.parse(tx.timestamp) || 0),
    Date.now(),
  );
  const recentSenderWindow = senderHistory.filter(
    (tx) => refNow - (Date.parse(tx.timestamp) || 0) <= 12 * 3600 * 1000,
  );
  const recipientInbound24h = activeHistory.filter(
    (tx) =>
      tx.recipientId === recipient.id &&
      refNow - (Date.parse(tx.timestamp) || 0) <= 24 * 3600 * 1000,
  );
  const recipientOutbound24h = activeHistory.filter(
    (tx) =>
      tx.senderId === recipient.id &&
      refNow - (Date.parse(tx.timestamp) || 0) <= 24 * 3600 * 1000,
  );
  const senderInbound24h = activeHistory.filter(
    (tx) =>
      tx.recipientId === sender.id &&
      !tx.isLiveSimTx &&
      refNow - (Date.parse(tx.timestamp) || 0) <= 24 * 3600 * 1000,
  );

  // 1. SMURFING_THRESHOLD (+38) — 12h scoped & closed against $849 / $1,050 bypasses
  const isNearThreshold = input.amountUsdc >= 800 && input.amountUsdc <= 999;
  const recentNearThresholdHistory = recentSenderWindow.filter(
    (tx) => tx.amountUsdc >= 800 && tx.amountUsdc <= 999,
  );
  const cumulativeRecentVolume =
    recentSenderWindow.reduce((sum, tx) => sum + tx.amountUsdc, 0) +
    input.amountUsdc;

  const isStructuringHit =
    (isNearThreshold &&
      (recentNearThresholdHistory.length >= 2 ||
        cumulativeRecentVolume >= 2200)) ||
    (recentSenderWindow.length >= 2 &&
      cumulativeRecentVolume >= 2400 &&
      input.amountUsdc >= 650);

  if (isStructuringHit) {
    typologies.add('Smurfing / Estructuración');
    rules.push({
      code: 'SMURFING_THRESHOLD',
      label: 'Fraccionamiento / estructuración en ventana corta (Smurfing)',
      points: 38,
      severity: 'critical',
      userExplanation:
        'Detectamos varios envíos seguidos de montos elevados o cercanos al umbral regulatorio en pocas horas.',
      analystEvidence: `Monto $${input.amountUsdc.toLocaleString('en-US')} USDC con ${recentSenderWindow.length} operaciones previas en 12h (volumen acumulado 12h: $${cumulativeRecentVolume.toLocaleString('en-US')} USDC).`,
    });
  }

  // 2. CORRIDOR_HOPPING (+28)
  const senderDestCountries = new Set(senderHistory.map((tx) => tx.toCountry));
  senderDestCountries.add(sender.country);
  senderDestCountries.add(recipient.country);

  const recent12hDestinations = new Set(
    recentSenderWindow.map((tx) => tx.toCountry),
  );
  recent12hDestinations.add(recipient.country);

  const recentNearThresholdDestinations = new Set(
    recentNearThresholdHistory.map((tx) => tx.toCountry),
  );
  if (isNearThreshold) recentNearThresholdDestinations.add(recipient.country);

  const recipientFlowCountries = new Set<string>([
    sender.country,
    recipient.country,
    ...recipientInbound24h.map((tx) => tx.fromCountry),
    ...recipientOutbound24h.map((tx) => tx.toCountry),
  ]);
  const senderRelayCountries = new Set<string>([
    sender.country,
    recipient.country,
    ...senderInbound24h.map((tx) => tx.fromCountry),
  ]);

  const isEstablishedCleanSender =
    sender.accountAgeDays >= 180 && sender.priorCleanTxCount >= 8;

  const hasOrganicMultiCorridorStructuring =
    (isNearThreshold &&
      recentNearThresholdHistory.length >= 2 &&
      recentNearThresholdDestinations.size >= 2) ||
    (recentSenderWindow.length >= 2 &&
      cumulativeRecentVolume >= 2400 &&
      recent12hDestinations.size >= 2);

  const hasLayeringChain =
    hasOrganicMultiCorridorStructuring ||
    (!isEstablishedCleanSender &&
      senderDestCountries.size >= 3 &&
      senderHistory.length >= 2) ||
    (!isEstablishedCleanSender &&
      senderInbound24h.length >= 1 &&
      senderRelayCountries.size >= 3) ||
    (!isEstablishedCleanSender &&
      recipientOutbound24h.length >= 1 &&
      recipientFlowCountries.size >= 3);

  if (hasLayeringChain) {
    typologies.add('Triangulación / Corridor Hopping');
    const corridorList = Array.from(
      new Set([
        ...senderDestCountries,
        ...senderRelayCountries,
        ...recipientFlowCountries,
      ]),
    ).join(' → ');
    rules.push({
      code: 'CORRIDOR_HOPPING',
      label: 'Salto rápido entre corredores LATAM (Layering)',
      points: 28,
      severity: 'high',
      userExplanation:
        'La ruta abarca múltiples países en pocas horas, un patrón que requiere validar el origen.',
      analystEvidence: `Trazabilidad de grafo abarca ${Math.max(senderDestCountries.size, senderRelayCountries.size, recipientFlowCountries.size)} jurisdicciones (${corridorList}) en ventana corta.`,
    });
  }

  // 3. MULE_FAN_IN (+42) — 24h scoped + protected against verified merchant false positives
  const distinctInboundSenders = new Set(
    recipientInbound24h.map((tx) => tx.senderId),
  );
  distinctInboundSenders.delete(sender.id);
  const recipientInboundTotal = recipientInbound24h.reduce(
    (sum, tx) => sum + tx.amountUsdc,
    0,
  );
  const recipientOutflowTotal = recipientOutbound24h.reduce(
    (sum, tx) => sum + tx.amountUsdc,
    0,
  );
  const hasRapidOutflow =
    recipientInboundTotal > 0 &&
    recipientOutflowTotal / recipientInboundTotal >= 0.6;
  const isVulnerableMuleTarget =
    recipient.verifiedTier === 'new_unverified' ||
    recipient.accountAgeDays <= 30 ||
    hasRapidOutflow;

  if (distinctInboundSenders.size >= 3 && isVulnerableMuleTarget) {
    typologies.add('Cuenta Mula / Fan-In P2P');
    rules.push({
      code: 'MULE_FAN_IN',
      label: 'Destino con patrón concentrador (Cuenta Mula)',
      points: 42,
      severity: 'critical',
      userExplanation: `Esta cuenta recibió depósitos de ${distinctInboundSenders.size} personas distintas en las últimas 24 horas${recipientOutflowTotal > 0 ? ' y retiró el dinero de inmediato' : ''}.`,
      analystEvidence: `In-degree 24h=${distinctInboundSenders.size} remitentes distintos hacia ${recipient.handle}; egreso rápido detectado de $${recipientOutflowTotal.toLocaleString('en-US')} USDC.`,
    });
  }

  // 4. NEW_ACCOUNT_SPIKE (+20)
  const isNewRecipientSpike =
    recipient.accountAgeDays <= 7 && input.amountUsdc >= 300;
  const isNewSenderHighVolume =
    sender.accountAgeDays <= 21 && cumulativeRecentVolume >= 2000;

  if (isNewRecipientSpike || isNewSenderHighVolume) {
    typologies.add('Pico en cuenta reciente');
    const ageUnit = (days: number) => (days === 1 ? '1 día' : `${days} días`);
    const detailUser = isNewRecipientSpike
      ? `La cuenta destino (${recipient.handle}) tiene apenas ${ageUnit(recipient.accountAgeDays)} de creada y no tiene historial verificado.`
      : `Tu cuenta tiene ${ageUnit(sender.accountAgeDays)} de antigüedad y supera USD 2,000 acumulados hoy.`;
    const detailAnalyst = isNewRecipientSpike
      ? `Receptor ${recipient.handle} (${ageUnit(recipient.accountAgeDays)}) recibe $${input.amountUsdc.toLocaleString('en-US')} USDC sin historial previo.`
      : `Remitente ${sender.handle} (${ageUnit(sender.accountAgeDays)}) acumula $${cumulativeRecentVolume.toLocaleString('en-US')} USDC en ventana corta.`;

    rules.push({
      code: 'NEW_ACCOUNT_SPIKE',
      label: 'Monto inusual en cuenta recién creada',
      points: 20,
      severity: 'medium',
      userExplanation: detailUser,
      analystEvidence: detailAnalyst,
    });
  }

  // 5. LARGE_UNVERIFIED_FIRST_SEND (+36 / +52) — closed against $1 probe bypass
  const pairHistory = activeHistory.filter(
    (tx) => tx.senderId === sender.id && tx.recipientId === recipient.id,
  );
  const priorCleanBetweenPair = pairHistory.filter((tx) =>
    tx.settled && tx.analystStatus !== 'escalated_ros' &&
    (tx.evaluation.decision === 'APPROVE_ZERO_FRICTION' || tx.analystStatus === 'marked_false_positive'),
  );
  const priorCleanPairVolume = priorCleanBetweenPair.reduce(
    (sum, tx) => sum + tx.amountUsdc,
    0,
  );
  const priorPair12hVolume = recentSenderWindow
    .filter((tx) => tx.recipientId === recipient.id)
    .reduce((sum, tx) => sum + tx.amountUsdc, 0);
  const combinedPair12h = priorPair12hVolume + input.amountUsdc;

  if (
    recipient.verifiedTier === 'new_unverified' &&
    priorCleanPairVolume < 500 &&
    (input.amountUsdc >= 1500 || combinedPair12h >= 1500)
  ) {
    const extraPts = combinedPair12h >= 3000 || input.amountUsdc >= 3000 ? 52 : 36;
    typologies.add('Envío alto a cuenta sin historial');
    rules.push({
      code: 'LARGE_UNVERIFIED_FIRST_SEND',
      label: 'Monto elevado hacia $belotag nuevo sin historial verificado',
      points: extraPts,
      severity: extraPts >= 50 ? 'critical' : 'high',
      userExplanation: `Envías $${input.amountUsdc.toLocaleString('en-US')} USDC hacia ${recipient.handle}, una cuenta nueva sin verificación ni historial consolidado contigo.`,
      analystEvidence: `Envío de $${input.amountUsdc.toLocaleString('en-US')} USDC (acumulado previo $${priorCleanPairVolume.toLocaleString('en-US')} USDC) hacia cuenta sin verificar ${recipient.handle}.`,
    });
  }

  // 6. SCAM_SOCIAL_ENGINEERING (+15)
  const normalizedConcept = normalizeText(input.concept);
  const matchedKeywords = SCAM_KEYWORDS.filter((kw) =>
    normalizedConcept.includes(normalizeText(kw)),
  );
  if (
    matchedKeywords.length > 0 &&
    recipient.verifiedTier === 'new_unverified'
  ) {
    typologies.add('Ingeniería social / Estafa P2P');
    rules.push({
      code: 'SCAM_SOCIAL_ENGINEERING',
      label: 'Señales de estafa P2P o cambio informal',
      points: 15,
      severity: 'high',
      userExplanation:
        'La nota menciona promesas típicas de estafas de cambio rápido por mensajería externa.',
      analystEvidence: `Palabras clave detectadas (${matchedKeywords.join(', ')}) hacia cuenta no verificada ${recipient.handle}.`,
    });
  }

  // 7. HIGH_VELOCITY (+18) when 3rd+ operation in 12h window
  if (recentSenderWindow.length >= 2) {
    typologies.add('Alta velocidad transaccional');
    rules.push({
      code: 'HIGH_VELOCITY',
      label: 'Alta frecuencia de envíos en ventana corta',
      points: 18,
      severity: 'medium',
      userExplanation:
        'Se registran múltiples transferencias consecutivas desde la misma cuenta en pocas horas.',
      analystEvidence: `${recentSenderWindow.length + 1} operaciones en las últimas 12 horas desde ${sender.handle}.`,
    });
  }

  // 8. TRUSTED_RECURRING (-28)
  const hasAnyRiskRule = rules.some(
    (r) =>
      r.code === 'MULE_FAN_IN' ||
      r.code === 'SMURFING_THRESHOLD' ||
      r.code === 'CORRIDOR_HOPPING' ||
      r.code === 'LARGE_UNVERIFIED_FIRST_SEND' ||
      r.code === 'SCAM_SOCIAL_ENGINEERING' ||
      r.code === 'NEW_ACCOUNT_SPIKE',
  );

  if (priorCleanBetweenPair.length >= 2 && !hasAnyRiskRule) {
    const avgAmount =
      priorCleanBetweenPair.reduce((sum, tx) => sum + tx.amountUsdc, 0) /
      priorCleanBetweenPair.length;
    if (input.amountUsdc <= avgAmount * 1.8) {
      rules.push({
        code: 'TRUSTED_RECURRING',
        label: 'Vínculo recurrente verificado (cero falsos positivos)',
        points: -28,
        severity: 'trust',
        userExplanation: `Reconocemos ${priorCleanBetweenPair.length} envíos previos exitosos entre tú y ${recipient.name} por montos similares.`,
        analystEvidence: `${priorCleanBetweenPair.length} operaciones limpias previas en corredor ${sender.country} → ${recipient.country} (promedio $${Math.round(avgAmount)} USDC).`,
      });
    }
  }

  // 9. UNBANKED_FIRST_TIME_SAFE (-10)
  if (
    recipient.verifiedTier === 'unbanked_basic' &&
    input.amountUsdc <= 300 &&
    !hasAnyRiskRule
  ) {
    rules.push({
      code: 'UNBANKED_FIRST_TIME_SAFE',
      label: 'Inclusión financiera segura (usuario no bancarizado)',
      points: -10,
      severity: 'trust',
      userExplanation: `${recipient.name} recibe en su cuenta digital simplificada sin necesidad de banco tradicional ni papeleo.`,
      analystEvidence: `Receptor ${recipient.handle} en cuenta simplificada dentro de umbral seguro (≤$300 USDC) sin vínculos de riesgo.`,
    });
  }

  // 10. ESTABLISHED_SENDER_CONTEXT (-7) when risk comes from external mule target (not smurfing)
  if (
    isEstablishedCleanSender &&
    !isStructuringHit &&
    rules.some((r) => r.code === 'MULE_FAN_IN')
  ) {
    rules.push({
      code: 'ESTABLISHED_SENDER_CONTEXT',
      label: 'Remitente confiable (alerta enfocada en protegerte)',
      points: -7,
      severity: 'trust',
      userExplanation:
        'Tu historial es sólido; la alerta protege tu dinero frente al comportamiento sospechoso de la cuenta receptora.',
      analystEvidence: `Remitente ${sender.handle} (${sender.accountAgeDays}d, ${sender.priorCleanTxCount} tx limpias) clasificado como posible víctima de cuenta mula, no perpetrador.`,
    });
  }

  const rawPoints = rules.reduce((sum, rule) => sum + rule.points, 0);
  const rawScore = rules.length === 0 ? 12 : rawPoints;
  const score = rules.length === 0 ? 12 : Math.max(6, Math.min(98, rawPoints));

  let decision: RiskDecision = 'APPROVE_ZERO_FRICTION';
  if (score >= 72) {
    decision = 'PROGRESSIVE_VERIFY_AML';
  } else if (score >= 35) {
    decision = 'WARN_HUMAN_CHECK';
  }

  const hasRecipientRisk = rules.some(
    (r) =>
      r.code === 'MULE_FAN_IN' ||
      r.code === 'SCAM_SOCIAL_ENGINEERING' ||
      r.code === 'LARGE_UNVERIFIED_FIRST_SEND' ||
      (r.code === 'NEW_ACCOUNT_SPIKE' && isNewRecipientSpike),
  );

  let userSummary = '';
  let analystSummary = '';

  if (decision === 'APPROVE_ZERO_FRICTION') {
    userSummary =
      rules.some((r) => r.code === 'TRUSTED_RECURRING')
        ? `Envío validado al instante sin fricción hacia ${recipient.handle}.`
        : `Operación legítima aprobada en milisegundos hacia ${recipient.handle}.`;
    analystSummary = `Riesgo bajo (${score}/100). Flujo consistente con actividad habitual; falso positivo prevenido.`;
  } else if (decision === 'WARN_HUMAN_CHECK') {
    userSummary = hasRecipientRisk
      ? `¡Espera antes de confirmar! Detectamos señales de riesgo hacia ${recipient.handle}. Tú decides si cancelar para proteger tus $${input.amountUsdc.toLocaleString('en-US')} USDC.`
      : `¡Atención antes de continuar! Detectamos actividad inusual en tu frecuencia o montos acumulados hacia ${recipient.handle}. Confirma si deseas proseguir.`;
    analystSummary = hasRecipientRisk
      ? `Alerta preventiva (${score}/100) hacia ${recipient.handle}. Control humano activado antes de liberar fondos.`
      : `Alerta preventiva (${score}/100) por velocidad/estructuración en ${sender.handle}. Control humano activado.`;
  } else {
    userSummary = `Necesitamos un respaldo rápido de origen de fondos para liberar este envío sin congelar tu cuenta por días.`;
    analystSummary = `Riesgo crítico (${score}/100): ${Array.from(typologies).join(' + ')}. Solicita verificación progresiva y queda listo para revisión ROS/SAR.`;
  }

  return {
    score,
    rawScore,
    decision,
    triggeredRules: rules,
    userSummary,
    analystSummary,
    typologies: Array.from(typologies),
    latencyMs: deterministicLatency(input),
  };
}

export function buildWebhookPayload(
  tx: Transaction,
  accounts: AccountProfile[],
): WebhookPayload {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const sender = accountMap.get(tx.senderId);
  const recipient = accountMap.get(tx.recipientId);

  const uxAction =
    tx.evaluation.decision === 'APPROVE_ZERO_FRICTION'
      ? 'ALLOW_INSTANT'
      : tx.evaluation.decision === 'WARN_HUMAN_CHECK'
        ? 'SHOW_HUMAN_WARNING_SHEET'
        : 'REQUIRE_1STEP_PROOF';

  return {
    endpoint: '/v1/pre-tx/evaluate',
    method: 'POST',
    request: {
      tx_id: tx.id,
      timestamp: tx.timestamp,
      sender_belotag: sender?.handle ?? tx.senderId,
      recipient_belotag: recipient?.handle ?? tx.recipientId,
      corridor: `${tx.fromCountry}->${tx.toCountry}`,
      asset: 'USDC',
      amount: tx.amountUsdc,
      note: tx.concept,
    },
    response: {
      decision: tx.evaluation.decision,
      ux_action: uxAction,
      risk_score: tx.evaluation.score,
      raw_score_uncapped: tx.evaluation.rawScore,
      score_range: '6-98',
      latency_ms: tx.evaluation.latencyMs,
      autonomous_fund_action: false,
      settled: Boolean(tx.settled),
      signals: tx.evaluation.triggeredRules.map((r) => ({
        code: r.code,
        points: r.points,
        severity: r.severity,
      })),
      human_disposition: tx.verificationStatus,
      sar_draft_id: tx.evaluation.score >= 35 ? `ROS-${tx.id}` : null,
    },
  };
}

export function computeKpis(
  transactions: Transaction[],
  accounts: AccountProfile[],
): KpiMetrics {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));

  let zeroFrictionCount = 0;
  let falsePositivesPrevented = 0;
  let scamsBlockedUsdc = 0;
  let activeAmlAlerts = 0;
  let totalLatency = 0;

  for (const tx of transactions) {
    totalLatency += tx.evaluation.latencyMs;

    if (
      tx.evaluation.decision === 'APPROVE_ZERO_FRICTION' &&
      tx.verificationStatus !== 'cancelled_by_user'
    ) {
      zeroFrictionCount += 1;
      const recipient = accountMap.get(tx.recipientId);
      if (
        tx.fromCountry !== tx.toCountry &&
        (recipient?.verifiedTier === 'unbanked_basic' ||
          tx.evaluation.triggeredRules.some((r) => r.code === 'TRUSTED_RECURRING'))
      ) {
        falsePositivesPrevented += 1;
      }
    }

    if (tx.analystStatus === 'marked_false_positive') {
      falsePositivesPrevented += 1;
    }

    if (tx.verificationStatus === 'cancelled_by_user') {
      scamsBlockedUsdc += tx.amountUsdc;
    }

    if (
      (tx.evaluation.decision === 'WARN_HUMAN_CHECK' ||
        tx.evaluation.decision === 'PROGRESSIVE_VERIFY_AML') &&
      tx.verificationStatus !== 'cancelled_by_user' &&
      tx.analystStatus === 'open'
    ) {
      activeAmlAlerts += 1;
    }
  }

  return {
    zeroFrictionCount,
    falsePositivesPrevented,
    scamsBlockedUsdc,
    activeAmlAlerts,
    avgLatencyMs:
      transactions.length > 0 ? Math.round(totalLatency / transactions.length) : 145,
  };
}

/**
 * Re-evaluates the payments beloShield approved without friction using a legacy,
 * context-free rulebook (no recurring-trust bonus, no unbanked safe pass), to show
 * how many legitimate LATAM payments a traditional AML stack would block.
 */
export function compareTraditionalPolicy(
  transactions: Transaction[],
  accounts: AccountProfile[],
): TraditionalComparison {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const adaptiveApproved = transactions.filter(
    (tx) =>
      tx.evaluation.decision === 'APPROVE_ZERO_FRICTION' &&
      tx.verificationStatus !== 'cancelled_by_user',
  );

  const blockedCleanTxs: TraditionalComparison['blockedCleanTxs'] = [];

  for (const tx of adaptiveApproved) {
    const sender = accountMap.get(tx.senderId);
    const recipient = accountMap.get(tx.recipientId);
    if (!sender || !recipient) continue;

    const repeatCount = transactions.filter(
      (t) =>
        t.senderId === tx.senderId &&
        t.recipientId === tx.recipientId &&
        Date.parse(t.timestamp) <= Date.parse(tx.timestamp),
    ).length;

    let reason: string | null = null;
    if (recipient.verifiedTier === 'unbanked_basic') {
      reason = 'Beneficiario sin cuenta bancaria tradicional';
    } else if (tx.toCountry === 'VE' || tx.fromCountry === 'VE') {
      reason = 'Corredor de alto riesgo por lista estática (VE)';
    } else if (tx.fromCountry !== tx.toCountry && tx.amountUsdc >= 1000) {
      reason = 'Monto transfronterizo ≥ USD 1,000 sin revisión de contexto';
    } else if (repeatCount >= 3) {
      reason = 'Envíos repetidos al mismo beneficiario';
    }

    if (reason) {
      blockedCleanTxs.push({
        txId: tx.id,
        route: `${sender.handle} → ${recipient.handle}`,
        amountUsdc: tx.amountUsdc,
        reason,
      });
    }
  }

  return {
    adaptiveZeroFriction: adaptiveApproved.length,
    traditionalZeroFriction: adaptiveApproved.length - blockedCleanTxs.length,
    traditionalFalsePositives: blockedCleanTxs.length,
    blockedCleanTxs,
  };
}

function latencyPercentile(sorted: number[], ratio: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(ratio * (sorted.length - 1)));
  return sorted[idx];
}

const TIER_META: Record<VerifiedTier, string> = {
  verified: 'Identidad verificada',
  unbanked_basic: 'Sin banco · Modo Simple',
  new_unverified: 'Cuentas nuevas sin historial',
};

export function computeNetworkAnalytics(
  transactions: Transaction[],
  accounts: AccountProfile[],
): NetworkAnalytics {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const totalTxCount = transactions.length;
  const feeSpread =
    FEE_COMPARISON.traditionalBankFeePct - FEE_COMPARISON.beloShieldFeePct;

  let totalVolumeUsdc = 0;
  let settledVolumeUsdc = 0;
  let heldVolumeUsdc = 0;
  let protectedVolumeUsdc = 0;
  let totalFeeSavingsUsdc = 0;

  let zeroFriction = 0;
  let cancelledScam = 0;
  let humanWarning = 0;
  let progressiveVerify = 0;

  const latencies: number[] = [];

  const riskBands: RiskBandBucket[] = [
    {
      id: 'band-0-19',
      label: 'Confianza',
      rangeLabel: '0–19',
      min: 0,
      max: 19,
      count: 0,
      volumeUsdc: 0,
      color: '#00C484',
      txIds: [],
    },
    {
      id: 'band-20-34',
      label: 'Normal',
      rangeLabel: '20–34',
      min: 20,
      max: 34,
      count: 0,
      volumeUsdc: 0,
      color: '#34D399',
      txIds: [],
    },
    {
      id: 'band-35-54',
      label: 'Preventivo',
      rangeLabel: '35–54',
      min: 35,
      max: 54,
      count: 0,
      volumeUsdc: 0,
      color: '#F59E0B',
      txIds: [],
    },
    {
      id: 'band-55-71',
      label: 'Elevado',
      rangeLabel: '55–71',
      min: 55,
      max: 71,
      count: 0,
      volumeUsdc: 0,
      color: '#F97316',
      txIds: [],
    },
    {
      id: 'band-72-100',
      label: 'Crítico AML',
      rangeLabel: '72–100',
      min: 72,
      max: 100,
      count: 0,
      volumeUsdc: 0,
      color: '#E11D48',
      txIds: [],
    },
  ];

  const corridorAcc = new Map<
    string,
    {
      fromCountry: Transaction['fromCountry'];
      toCountry: Transaction['toCountry'];
      count: number;
      volumeUsdc: number;
      scoreSum: number;
      cleanCount: number;
      riskCount: number;
      feeSavingsUsdc: number;
    }
  >();

  const ruleAcc = new Map<
    string,
    { label: string; count: number; totalPoints: number; isTrust: boolean }
  >();

  const tierAcc = new Map<
    VerifiedTier,
    { txCount: number; volumeUsdc: number; zeroFrictionCount: number; scoreSum: number }
  >([
    ['verified', { txCount: 0, volumeUsdc: 0, zeroFrictionCount: 0, scoreSum: 0 }],
    ['unbanked_basic', { txCount: 0, volumeUsdc: 0, zeroFrictionCount: 0, scoreSum: 0 }],
    ['new_unverified', { txCount: 0, volumeUsdc: 0, zeroFrictionCount: 0, scoreSum: 0 }],
  ]);

  for (const tx of transactions) {
    const score = tx.evaluation.score;
    const isCancelled = tx.verificationStatus === 'cancelled_by_user';
    const isCleanApproved =
      !isCancelled && tx.evaluation.decision === 'APPROVE_ZERO_FRICTION';

    totalVolumeUsdc += tx.amountUsdc;
    if (isCancelled) {
      protectedVolumeUsdc += tx.amountUsdc;
      cancelledScam += 1;
    } else {
      if (tx.settled) settledVolumeUsdc += tx.amountUsdc;
      else heldVolumeUsdc += tx.amountUsdc;

      if (tx.evaluation.decision === 'APPROVE_ZERO_FRICTION') zeroFriction += 1;
      else if (tx.evaluation.decision === 'WARN_HUMAN_CHECK') humanWarning += 1;
      else progressiveVerify += 1;
    }

    const txSavings =
      isCleanApproved && tx.fromCountry !== tx.toCountry
        ? tx.amountUsdc * feeSpread
        : 0;
    totalFeeSavingsUsdc += txSavings;

    latencies.push(tx.evaluation.latencyMs);

    const band = riskBands.find((b) => score >= b.min && score <= b.max);
    if (band) {
      band.count += 1;
      band.volumeUsdc = +(band.volumeUsdc + tx.amountUsdc).toFixed(2);
      band.txIds.push(tx.id);
    }

    const corridorKey = `${tx.fromCountry} → ${tx.toCountry}`;
    const cEntry = corridorAcc.get(corridorKey) ?? {
      fromCountry: tx.fromCountry,
      toCountry: tx.toCountry,
      count: 0,
      volumeUsdc: 0,
      scoreSum: 0,
      cleanCount: 0,
      riskCount: 0,
      feeSavingsUsdc: 0,
    };
    cEntry.count += 1;
    cEntry.volumeUsdc += tx.amountUsdc;
    cEntry.scoreSum += score;
    if (score >= 35) cEntry.riskCount += 1;
    else cEntry.cleanCount += 1;
    cEntry.feeSavingsUsdc += txSavings;
    corridorAcc.set(corridorKey, cEntry);

    for (const rule of tx.evaluation.triggeredRules) {
      const existingRule = ruleAcc.get(rule.code) ?? {
        label: rule.label,
        count: 0,
        totalPoints: 0,
        isTrust: rule.points < 0,
      };
      existingRule.count += 1;
      existingRule.totalPoints += rule.points;
      ruleAcc.set(rule.code, existingRule);
    }

    const recipientTier =
      accountMap.get(tx.recipientId)?.verifiedTier ??
      accountMap.get(tx.senderId)?.verifiedTier ??
      'new_unverified';
    const tEntry = tierAcc.get(recipientTier)!;
    tEntry.txCount += 1;
    tEntry.volumeUsdc += tx.amountUsdc;
    tEntry.scoreSum += score;
    if (isCleanApproved) tEntry.zeroFrictionCount += 1;
  }

  latencies.sort((a, b) => a - b);
  const avgLatencyMs =
    totalTxCount > 0
      ? Math.round(latencies.reduce((s, n) => s + n, 0) / totalTxCount)
      : 0;

  const comparison = compareTraditionalPolicy(transactions, accounts);
  const adaptiveApprovalRatePct =
    totalTxCount > 0
      ? Math.round((comparison.adaptiveZeroFriction / totalTxCount) * 100)
      : 0;
  const traditionalApprovalRatePct =
    totalTxCount > 0
      ? Math.round((comparison.traditionalZeroFriction / totalTxCount) * 100)
      : 0;

  const corridors: CorridorStat[] = Array.from(corridorAcc.entries())
    .map(([corridor, d]) => ({
      corridor,
      fromCountry: d.fromCountry,
      toCountry: d.toCountry,
      count: d.count,
      volumeUsdc: +d.volumeUsdc.toFixed(2),
      avgScore: d.count > 0 ? Math.round(d.scoreSum / d.count) : 0,
      cleanCount: d.cleanCount,
      riskCount: d.riskCount,
      feeSavingsUsdc: +d.feeSavingsUsdc.toFixed(2),
    }))
    .sort((a, b) => b.volumeUsdc - a.volumeUsdc || b.count - a.count);

  const allRules: RuleStat[] = Array.from(ruleAcc.entries()).map(([code, r]) => ({
    code,
    label: r.label,
    count: r.count,
    avgPoints: r.count > 0 ? Math.round(r.totalPoints / r.count) : 0,
    isTrust: r.isTrust,
  }));

  const riskRules = allRules
    .filter((r) => !r.isTrust)
    .sort((a, b) => b.count - a.count || b.avgPoints - a.avgPoints)
    .slice(0, 6);
  const trustRules = allRules
    .filter((r) => r.isTrust)
    .sort((a, b) => b.count - a.count || a.avgPoints - b.avgPoints)
    .slice(0, 4);

  const tierStats: TierStat[] = (
    ['verified', 'unbanked_basic', 'new_unverified'] as VerifiedTier[]
  ).map((tier) => {
    const accountCount = accounts.filter((a) => a.verifiedTier === tier).length;
    const d = tierAcc.get(tier)!;
    return {
      tier,
      label: TIER_META[tier],
      accountCount,
      txCount: d.txCount,
      volumeUsdc: +d.volumeUsdc.toFixed(2),
      zeroFrictionRatePct:
        d.txCount > 0 ? Math.round((d.zeroFrictionCount / d.txCount) * 100) : 0,
      avgScore: d.txCount > 0 ? Math.round(d.scoreSum / d.txCount) : 0,
    };
  });

  return {
    totalTxCount,
    totalVolumeUsdc: +totalVolumeUsdc.toFixed(2),
    settledVolumeUsdc: +settledVolumeUsdc.toFixed(2),
    heldVolumeUsdc: +heldVolumeUsdc.toFixed(2),
    protectedVolumeUsdc: +protectedVolumeUsdc.toFixed(2),
    totalFeeSavingsUsdc: +totalFeeSavingsUsdc.toFixed(2),
    adaptiveApprovalRatePct,
    traditionalApprovalRatePct,
    adaptiveZeroFrictionCount: comparison.adaptiveZeroFriction,
    traditionalZeroFrictionCount: comparison.traditionalZeroFriction,
    traditionalFalsePositives: comparison.traditionalFalsePositives,
    approvalLiftPts: adaptiveApprovalRatePct - traditionalApprovalRatePct,
    p50LatencyMs: latencyPercentile(latencies, 0.5),
    p95LatencyMs: latencyPercentile(latencies, 0.95),
    avgLatencyMs,
    decisionBreakdown: {
      zeroFriction,
      cancelledScam,
      humanWarning,
      progressiveVerify,
    },
    riskBands,
    corridors,
    riskRules,
    trustRules,
    tierStats,
  };
}
