import type {
  AccountProfile,
  BrainResponse,
  CountryCode,
  RiskDecision,
  RuleSeverity,
  Transaction,
  VerifiedTier,
} from '../types/aml';
import { COUNTRY_META } from '../data/mockNetwork';

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function formatTierLabel(tier: VerifiedTier | undefined): string {
  if (tier === 'verified') return 'Identidad verificada';
  if (tier === 'unbanked_basic') return 'Cuenta digital simplificada (sin banco)';
  return 'Cuenta nueva sin verificar';
}

export function formatDecisionLabel(decision: RiskDecision): string {
  if (decision === 'APPROVE_ZERO_FRICTION') return 'Aprobado sin fricción';
  if (decision === 'WARN_HUMAN_CHECK') return 'Alerta preventiva · Control humano';
  return 'Verificación progresiva AML';
}

const FULL_COUNTRY_NAMES: Record<string, CountryCode> = {
  colombia: 'CO',
  venezuela: 'VE',
  argentina: 'AR',
  mexico: 'MX',
  peru: 'PE',
  panama: 'PA',
  eeuu: 'US',
  usa: 'US',
};

const ISO_CODES: CountryCode[] = ['CO', 'VE', 'AR', 'MX', 'PE', 'PA', 'US'];

export const QUICK_BRAIN_CHIPS: Array<{ label: string; query: string }> = [
  {
    label: 'Smurfing hoy',
    query: '¿Qué cuentas muestran smurfing o fraccionamiento hoy?',
  },
  {
    label: 'Mula $cambio.rapido99',
    query: '¿Por qué $cambio.rapido99 es cuenta mula?',
  },
  {
    label: 'Corredor CO→PE→PA',
    query: 'Resumen de alertas en corredor CO → PE → PA',
  },
  {
    label: 'Pagos protegidos',
    query: '¿Qué pagos legítimos evitamos bloquear hoy?',
  },
  {
    label: 'Borrador ROS/SAR',
    query: 'Prepara el borrador ROS/SAR de la alerta más crítica',
  },
];

export const QUICK_BRAIN_PROMPTS: string[] = QUICK_BRAIN_CHIPS.map(
  (c) => c.query,
);

function extractCountries(rawQuery: string): Set<CountryCode> {
  const matched = new Set<CountryCode>();
  const norm = normalize(rawQuery);

  for (const [name, code] of Object.entries(FULL_COUNTRY_NAMES)) {
    if (new RegExp(`\\b${name}\\b`, 'i').test(norm)) {
      matched.add(code);
    }
  }

  // Match 2-letter codes ONLY when uppercase in raw query or adjacent to corridor arrows
  for (const code of ISO_CODES) {
    const upperRegex = new RegExp(`\\b${code}\\b`);
    const arrowRegex = new RegExp(`(→|->)\\s*${code}\\b|\\b${code}\\s*(→|->)`, 'i');
    if (upperRegex.test(rawQuery) || arrowRegex.test(rawQuery)) {
      matched.add(code);
    }
  }

  return matched;
}

export function querySecondBrain(
  query: string,
  accounts: AccountProfile[],
  transactions: Transaction[],
): BrainResponse {
  const raw = query.trim();
  const q = normalize(raw);

  // 0. Greeting / Help intent
  if (/^(hola|buenas|hey|hi|ayuda|que puedes hacer|como funciona)[!?. ]*$/i.test(q)) {
    return {
      intent: 'help',
      answerTitle: 'Segundo Cerebro AML · Guía rápida',
      summary:
        'Analizo en vivo la red de envíos LATAM, explico señales de riesgo y preparo borradores ROS/SAR sin API keys externas.',
      metrics: [
        { label: 'Cuentas', value: String(accounts.length), tone: 'neutral' },
        { label: 'Movimientos', value: String(transactions.length), tone: 'neutral' },
      ],
      tags: ['Consulta por $belotag', 'Corredores LATAM', 'ROS / SAR'],
      bullets: [
        'Escribe cualquier $belotag (ej. "$cambio.rapido99" o "$valeria.dev") para auditar su red.',
        'Consulta un corredor o país (ej. "CO → PE → PA" o "Venezuela").',
        'Pide tipologías ("smurfing", "cuentas mula", "pagos legítimos") o genera un ROS/SAR.',
      ],
      highlightedAccountIds: [],
      highlightedTxIds: [],
      suggestedAction: 'Toca cualquier acceso rápido arriba para probar.',
    };
  }

  // 1. Specific $belotag, @handle, or full name (sorted longest first with boundary check)
  const sortedAccounts = [...accounts].sort(
    (a, b) => b.handle.length - a.handle.length,
  );
  const matchedAccount = sortedAccounts.find((acc) => {
    const cleanHandle = normalize(acc.handle.replace(/^[$@]+/, ''));
    const cleanName = normalize(acc.name);
    const handleEscaped = cleanHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const handleRegex = new RegExp(`(^|[^a-z0-9._-])${handleEscaped}([^a-z0-9._-]|$)`);
    return (
      handleRegex.test(q) ||
      (cleanName.length > 5 && q.includes(cleanName))
    );
  });

  if (matchedAccount) {
    const relatedTxs = transactions.filter(
      (tx) =>
        tx.senderId === matchedAccount.id || tx.recipientId === matchedAccount.id,
    );
    const inboundActive = relatedTxs.filter(
      (tx) =>
        tx.recipientId === matchedAccount.id &&
        tx.verificationStatus !== 'cancelled_by_user',
    );
    const outboundActive = relatedTxs.filter(
      (tx) =>
        tx.senderId === matchedAccount.id &&
        tx.verificationStatus !== 'cancelled_by_user',
    );
    const distinctSenders = new Set(inboundActive.map((tx) => tx.senderId));
    const maxScore = relatedTxs.reduce(
      (m, tx) => Math.max(m, tx.evaluation.score),
      0,
    );
    const totalMoved = relatedTxs.reduce((s, tx) => s + tx.amountUsdc, 0);
    const allTypologies = Array.from(
      new Set(relatedTxs.flatMap((tx) => tx.evaluation.typologies)),
    );
    const sortedRelated = [...relatedTxs].sort(
      (a, b) => b.evaluation.score - a.evaluation.score,
    );
    const topTx = sortedRelated[0];
    const ageLabel =
      matchedAccount.accountAgeDays === 1
        ? '1 día'
        : `${matchedAccount.accountAgeDays} días`;

    return {
      intent: 'account',
      answerTitle: `${matchedAccount.handle} · ${COUNTRY_META[matchedAccount.country].countryName}`,
      summary: `${matchedAccount.name} (${ageLabel} · ${formatTierLabel(matchedAccount.verifiedTier)}). ${matchedAccount.description}`,
      metrics: [
        {
          label: 'Score máx.',
          value: `${maxScore}/100`,
          tone: maxScore >= 70 ? 'bad' : maxScore >= 35 ? 'warn' : 'good',
        },
        {
          label: 'Volumen',
          value: `$${totalMoved.toLocaleString('en-US')}`,
          tone: 'neutral',
        },
        {
          label: 'Flujo red',
          value: `${inboundActive.length} in (${distinctSenders.size} rem.) / ${outboundActive.length} out`,
          tone: distinctSenders.size >= 3 ? 'warn' : 'neutral',
        },
      ],
      tags:
        allTypologies.length > 0
          ? allTypologies
          : ['Actividad sin señales de riesgo'],
      featuredTxIds: sortedRelated.slice(0, 3).map((tx) => tx.id),
      bullets: [],
      highlightedAccountIds: [
        matchedAccount.id,
        ...relatedTxs.flatMap((tx) => [tx.senderId, tx.recipientId]),
      ],
      highlightedTxIds: relatedTxs.map((tx) => tx.id),
      suggestedAction:
        maxScore >= 70
          ? 'Escalar a Reporte ROS/SAR y validar origen de fondos.'
          : maxScore >= 35
            ? 'Mantener alerta preventiva para remitentes.'
            : 'Cuenta saludable · mantener envío sin fricción.',
      rosCandidateTxId: maxScore >= 35 ? topTx?.id : undefined,
    };
  }

  // 2. Smurfing / Structuring
  if (
    q.includes('smurf') ||
    q.includes('fraccion') ||
    q.includes('estructur') ||
    q.includes('umbral') ||
    q.includes('lavado')
  ) {
    const smurfTxs = transactions
      .filter((tx) =>
        tx.evaluation.triggeredRules.some(
          (r) => r.code === 'SMURFING_THRESHOLD' || r.code === 'CORRIDOR_HOPPING',
        ),
      )
      .sort((a, b) => b.evaluation.score - a.evaluation.score);

    const smurfSenders = new Set(smurfTxs.map((tx) => tx.senderId));
    const ringTxs = transactions
      .filter(
        (tx) =>
          smurfTxs.some((s) => s.id === tx.id) ||
          (smurfSenders.has(tx.senderId) && tx.evaluation.score >= 35),
      )
      .sort((a, b) => b.evaluation.score - a.evaluation.score);

    const involvedAccounts = Array.from(
      new Set(ringTxs.flatMap((tx) => [tx.senderId, tx.recipientId])),
    );
    const totalVolume = ringTxs.reduce((s, tx) => s + tx.amountUsdc, 0);
    const countries = Array.from(
      new Set(
        ringTxs.flatMap((tx) => [tx.fromCountry, tx.toCountry]),
      ),
    );

    return {
      intent: 'smurfing',
      answerTitle: 'Smurfing y Triangulación Cross-Border',
      summary:
        ringTxs.length > 0
          ? `Operaciones estructuradas por debajo de USD 1,000 conectando ${countries.join(' · ')}.`
          : 'No hay operaciones activas de smurfing en este momento.',
      metrics: [
        { label: 'Operaciones', value: String(ringTxs.length), tone: 'bad' },
        {
          label: 'Volumen',
          value: `$${totalVolume.toLocaleString('en-US')}`,
          tone: 'warn',
        },
        {
          label: 'Jurisdicciones',
          value: String(countries.length),
          tone: 'neutral',
        },
      ],
      tags: Array.from(
        new Set(ringTxs.flatMap((tx) => tx.evaluation.typologies)),
      ).slice(0, 4),
      featuredTxIds: ringTxs.slice(0, 3).map((tx) => tx.id),
      bullets: [],
      highlightedAccountIds: involvedAccounts,
      highlightedTxIds: ringTxs.map((tx) => tx.id),
      suggestedAction:
        'Solicitar respaldo en 1 paso y emitir borrador ROS/SAR.',
      rosCandidateTxId: ringTxs[0]?.id,
    };
  }

  // 3. Mule / Scam / Fan-in
  if (
    q.includes('mula') ||
    q.includes('estafa') ||
    q.includes('fan-in') ||
    q.includes('fan in') ||
    q.includes('fraude')
  ) {
    const muleTxs = transactions
      .filter((tx) =>
        tx.evaluation.triggeredRules.some(
          (r) =>
            r.code === 'MULE_FAN_IN' || r.code === 'SCAM_SOCIAL_ENGINEERING',
        ),
      )
      .sort((a, b) => b.evaluation.score - a.evaluation.score);

    const accountsInvolved = Array.from(
      new Set(muleTxs.flatMap((tx) => [tx.senderId, tx.recipientId])),
    );
    const cancelledCount = muleTxs.filter(
      (tx) => tx.verificationStatus === 'cancelled_by_user',
    ).length;
    const totalProtected = muleTxs
      .filter((tx) => tx.verificationStatus === 'cancelled_by_user')
      .reduce((s, tx) => s + tx.amountUsdc, 0);

    return {
      intent: 'mule',
      answerTitle: 'Cluster de Cuentas Mula y Estafas P2P',
      summary:
        muleTxs.length > 0
          ? 'Concentración fan-in de múltiples remitentes hacia nodos puente con salida rápida.'
          : 'No hay actividad reciente de cuentas mula en la red.',
      metrics: [
        { label: 'Alertas mula', value: String(muleTxs.length), tone: 'warn' },
        {
          label: 'Canceladas',
          value: String(cancelledCount),
          tone: 'good',
        },
        {
          label: 'Protegido',
          value: `$${totalProtected.toLocaleString('en-US')}`,
          tone: 'good',
        },
      ],
      tags: ['Fan-in 24h', 'Ingeniería social P2P', 'Control humano'],
      featuredTxIds: muleTxs.slice(0, 3).map((tx) => tx.id),
      bullets: [],
      highlightedAccountIds: accountsInvolved,
      highlightedTxIds: muleTxs.map((tx) => tx.id),
      suggestedAction:
        'Mantener alerta preventiva activa antes de confirmar envíos.',
      rosCandidateTxId: muleTxs[0]?.id,
    };
  }

  // 4. False positives / Legitimate / Unbanked
  if (
    q.includes('legit') ||
    q.includes('falso') ||
    q.includes('bancariz') ||
    q.includes('limpio') ||
    q.includes('fricc')
  ) {
    const cleanTxs = [...transactions]
      .filter((tx) => tx.evaluation.decision === 'APPROVE_ZERO_FRICTION')
      .reverse();
    const involved = Array.from(
      new Set(cleanTxs.flatMap((tx) => [tx.senderId, tx.recipientId])),
    );
    const unbankedCount = cleanTxs.filter((tx) =>
      tx.evaluation.triggeredRules.some(
        (r) => r.code === 'UNBANKED_FIRST_TIME_SAFE',
      ),
    ).length;
    const cleanVolume = cleanTxs.reduce((s, tx) => s + tx.amountUsdc, 0);

    return {
      intent: 'legit',
      answerTitle: 'Pagos Legítimos Aprobados Sin Fricción',
      summary:
        'Liberados automáticamente gracias a historial recurrente verificado e inclusión segura para no bancarizados.',
      metrics: [
        { label: 'Aprobados', value: String(cleanTxs.length), tone: 'good' },
        { label: 'No bancarizados', value: String(unbankedCount), tone: 'good' },
        {
          label: 'Volumen limpio',
          value: `$${cleanVolume.toLocaleString('en-US')}`,
          tone: 'neutral',
        },
      ],
      tags: ['0 Falsos Positivos', 'Inclusión LATAM', '< 200 ms'],
      featuredTxIds: cleanTxs.slice(0, 3).map((tx) => tx.id),
      bullets: [],
      highlightedAccountIds: involved,
      highlightedTxIds: cleanTxs.map((tx) => tx.id),
      suggestedAction: 'Cero intervención · flujo verificado en tiempo real.',
    };
  }

  // 5. ROS / SAR request
  if (
    q.includes('ros') ||
    q.includes('sar') ||
    q.includes('reporte') ||
    q.includes('uif') ||
    q.includes('critica')
  ) {
    const topAlert = [...transactions].sort(
      (a, b) => b.evaluation.score - a.evaluation.score,
    )[0];
    if (topAlert) {
      return {
        intent: 'ros',
        answerTitle: `Prioridad ROS / SAR · ${topAlert.id}`,
        summary: topAlert.evaluation.analystSummary,
        metrics: [
          {
            label: 'Score riesgo',
            value: `${topAlert.evaluation.score}/100`,
            tone: 'bad',
          },
          {
            label: 'Monto',
            value: `$${topAlert.amountUsdc.toLocaleString('en-US')}`,
            tone: 'warn',
          },
          {
            label: 'Señales',
            value: String(
              topAlert.evaluation.triggeredRules.filter((r) => r.points > 0)
                .length,
            ),
            tone: 'neutral',
          },
        ],
        tags: topAlert.evaluation.typologies,
        featuredTxIds: [topAlert.id],
        bullets: [],
        highlightedAccountIds: [topAlert.senderId, topAlert.recipientId],
        highlightedTxIds: [topAlert.id],
        suggestedAction:
          'Abre el borrador oficial ROS/SAR para revisarlo o descargarlo.',
        rosCandidateTxId: topAlert.id,
      };
    }
  }

  // 6. Corridor / Country filter — prioritizes intra-corridor & highest risk alerts first
  const matchedCountries = extractCountries(raw);
  if (matchedCountries.size > 0) {
    const corridorTxs = transactions
      .filter(
        (tx) =>
          matchedCountries.has(tx.fromCountry) ||
          matchedCountries.has(tx.toCountry),
      )
      .sort((a, b) => {
        const aBoth =
          matchedCountries.has(a.fromCountry) && matchedCountries.has(a.toCountry)
            ? 1
            : 0;
        const bBoth =
          matchedCountries.has(b.fromCountry) && matchedCountries.has(b.toCountry)
            ? 1
            : 0;
        if (b.evaluation.score !== a.evaluation.score) {
          return b.evaluation.score - a.evaluation.score;
        }
        return bBoth - aBoth;
      });

    const alertsInCorridor = corridorTxs.filter(
      (tx) => tx.evaluation.score >= 35,
    );
    const displayTxs =
      alertsInCorridor.length > 0 ? alertsInCorridor : corridorTxs;
    const involved = Array.from(
      new Set(displayTxs.slice(0, 6).flatMap((tx) => [tx.senderId, tx.recipientId])),
    );
    const countryNames = Array.from(matchedCountries)
      .map((c) => `${COUNTRY_META[c].countryName} (${c})`)
      .join(' · ');
    const corridorVolume = displayTxs.reduce((s, t) => s + t.amountUsdc, 0);

    return {
      intent: 'corridor',
      answerTitle: `Corredor ${Array.from(matchedCountries).join(' → ')}`,
      summary: `Actividad en ${countryNames} priorizando operaciones de mayor riesgo.`,
      metrics: [
        {
          label: 'Total flujos',
          value: String(corridorTxs.length),
          tone: 'neutral',
        },
        {
          label: 'Alertas',
          value: String(alertsInCorridor.length),
          tone: alertsInCorridor.length > 0 ? 'bad' : 'good',
        },
        {
          label: 'Volumen foco',
          value: `$${corridorVolume.toLocaleString('en-US')}`,
          tone: 'neutral',
        },
      ],
      tags: Array.from(
        new Set(displayTxs.flatMap((tx) => tx.evaluation.typologies)),
      ).slice(0, 3),
      featuredTxIds: displayTxs.slice(0, 3).map((tx) => tx.id),
      bullets: [],
      highlightedAccountIds: involved,
      highlightedTxIds: displayTxs.slice(0, 6).map((tx) => tx.id),
      suggestedAction:
        alertsInCorridor.length > 0
          ? 'Inspeccionar nodos puente o generar borrador ROS/SAR.'
          : 'Corredor operando dentro de parámetros normales.',
      rosCandidateTxId: alertsInCorridor[0]?.id,
    };
  }

  // 7. Dynamic General Intelligence Fallback
  const flagged = [...transactions]
    .filter((tx) => tx.evaluation.score >= 35)
    .sort((a, b) => b.evaluation.score - a.evaluation.score);
  const cleanCount = transactions.length - flagged.length;
  const openCount = flagged.filter(
    (tx) =>
      tx.analystStatus === 'open' &&
      tx.verificationStatus !== 'cancelled_by_user',
  ).length;

  return {
    intent: 'summary',
    answerTitle: 'Resumen Ejecutivo del Segundo Cerebro AML',
    summary: `Red LATAM monitoreada en tiempo real con trazabilidad explicable sobre ${accounts.length} cuentas.`,
    metrics: [
      { label: 'Sin fricción', value: String(cleanCount), tone: 'good' },
      {
        label: 'Alertas abiertas',
        value: String(openCount),
        tone: openCount > 0 ? 'bad' : 'good',
      },
      {
        label: 'Movimientos',
        value: String(transactions.length),
        tone: 'neutral',
      },
    ],
    tags: Array.from(
      new Set(flagged.flatMap((tx) => tx.evaluation.typologies)),
    ).slice(0, 3),
    featuredTxIds: flagged.slice(0, 3).map((tx) => tx.id),
    bullets: [],
    highlightedAccountIds: flagged
      .slice(0, 4)
      .flatMap((tx) => [tx.senderId, tx.recipientId]),
    highlightedTxIds: flagged.slice(0, 4).map((tx) => tx.id),
    suggestedAction:
      'Consulta cualquier $belotag, país o genera el borrador ROS/SAR.',
    rosCandidateTxId: flagged[0]?.id,
  };
}

export interface RosSubjectInfo {
  name: string;
  handle: string;
  countryName: string;
  countryCode: CountryCode;
  accountAgeDays: number;
  tierLabel: string;
}

export interface RosSignalInfo {
  label: string;
  points: number;
  severity: RuleSeverity;
  evidence: string;
}

export interface RosReportData {
  referenceId: string;
  generatedAt: string;
  corridorLabel: string;
  score: number;
  decisionLabel: string;
  typologies: string[];
  sender: RosSubjectInfo;
  recipient: RosSubjectInfo;
  amountUsdc: number;
  concept: string;
  signals: RosSignalInfo[];
  cluster: {
    relatedTxCount: number;
    totalVolumeUsdc: number;
    connectedHandles: string[];
  };
  verificationLabel: string;
  verificationDocLabel?: string;
  analystLabel: string;
}

export function buildRosReportData(
  tx: Transaction,
  accounts: AccountProfile[],
  allTransactions: Transaction[],
): RosReportData {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const sender = accountMap.get(tx.senderId);
  const recipient = accountMap.get(tx.recipientId);

  const relatedTxs = allTransactions.filter(
    (item) =>
      item.senderId === tx.senderId ||
      item.recipientId === tx.senderId ||
      item.recipientId === tx.recipientId ||
      item.senderId === tx.recipientId,
  );
  const totalVolumeUsdc = relatedTxs.reduce(
    (sum, item) => sum + item.amountUsdc,
    0,
  );

  const connectedHandles = Array.from(
    new Set(
      relatedTxs.flatMap((item) => [
        accountMap.get(item.senderId)?.handle ?? item.senderId,
        accountMap.get(item.recipientId)?.handle ?? item.recipientId,
      ]),
    ),
  );

  const verificationLabelMap: Record<Transaction['verificationStatus'], string> = {
    none: 'No requerida',
    pending: 'Pendiente de respaldo por parte del usuario (verificación progresiva)',
    submitted_invoice: 'Respaldo cargado: Factura freelance / exportación',
    submitted_payroll: 'Respaldo cargado: Recibo de nómina / honorarios',
    submitted_remittance: 'Respaldo cargado: Declaración de remesa familiar',
    cancelled_by_user: 'Operación cancelada preventivamente por el usuario tras alerta humana',
    confirmed_with_warning: 'Usuario confirmó continuar bajo advertencia explícita',
  };

  const analystLabelMap: Record<Transaction['analystStatus'], string> = {
    open: 'Abierta · En revisión de analista',
    approved_released: 'Liberada manualmente por cumplimiento',
    escalated_ros: 'Escalada formalmente para envío a UIF (ROS/SAR)',
    marked_false_positive: 'Cerrada como falso positivo',
  };

  const resolvedAnalystLabel =
    tx.verificationStatus === 'cancelled_by_user'
      ? 'Cerrada automáticamente · Fondos protegidos por control humano'
      : analystLabelMap[tx.analystStatus];

  return {
    referenceId: `ROS-${tx.id}`,
    generatedAt: new Date().toLocaleString('es-CO'),
    corridorLabel: `${COUNTRY_META[tx.fromCountry].countryName} (${tx.fromCountry}) → ${COUNTRY_META[tx.toCountry].countryName} (${tx.toCountry})`,
    score: tx.evaluation.score,
    decisionLabel: formatDecisionLabel(tx.evaluation.decision),
    typologies:
      tx.evaluation.typologies.length > 0
        ? tx.evaluation.typologies
        : ['Operación inusual en revisión'],
    sender: {
      name: sender?.name ?? tx.senderId,
      handle: sender?.handle ?? tx.senderId,
      countryName: COUNTRY_META[tx.fromCountry].countryName,
      countryCode: tx.fromCountry,
      accountAgeDays: sender?.accountAgeDays ?? 0,
      tierLabel: formatTierLabel(sender?.verifiedTier),
    },
    recipient: {
      name: recipient?.name ?? tx.recipientId,
      handle: recipient?.handle ?? tx.recipientId,
      countryName: COUNTRY_META[tx.toCountry].countryName,
      countryCode: tx.toCountry,
      accountAgeDays: recipient?.accountAgeDays ?? 0,
      tierLabel: formatTierLabel(recipient?.verifiedTier),
    },
    amountUsdc: tx.amountUsdc,
    concept: tx.concept,
    signals: tx.evaluation.triggeredRules
      .filter((r) => r.points > 0)
      .map((r) => ({
        label: r.label,
        points: r.points,
        severity: r.severity,
        evidence: r.analystEvidence,
      })),
    cluster: {
      relatedTxCount: relatedTxs.length,
      totalVolumeUsdc,
      connectedHandles,
    },
    verificationLabel: verificationLabelMap[tx.verificationStatus],
    verificationDocLabel: tx.verificationDocLabel,
    analystLabel: resolvedAnalystLabel,
  };
}

export function generateRosReport(
  tx: Transaction,
  accounts: AccountProfile[],
  allTransactions: Transaction[],
): string {
  const data = buildRosReportData(tx, accounts, allTransactions);
  const signalLines = data.signals
    .map(
      (s, idx) =>
        `  ${idx + 1}. ${s.label} (+${s.points} pts)\n     Evidencia: ${s.evidence}`,
    )
    .join('\n');

  return [
    'REPORTE DE OPERACIÓN SOSPECHOSA (ROS / SAR) — BELOSHIELD',
    '====================================================================',
    `ID de Referencia:      ${data.referenceId}`,
    `Fecha de Generación:   ${data.generatedAt}`,
    `Corredor Evaluado:     ${data.corridorLabel}`,
    `Nivel de Riesgo:       ${data.score}/100 (${data.decisionLabel})`,
    `Tipologías GAFI/LATAM: ${data.typologies.join(' · ')}`,
    '',
    '1. SUJETOS INVOLUCRADOS (DATOS SINTÉTICOS DE SIMULACIÓN)',
    `   Originante:   ${data.sender.name} (${data.sender.handle}) · ${data.sender.countryName} · ${data.sender.accountAgeDays} días · ${data.sender.tierLabel}`,
    `   Beneficiario: ${data.recipient.name} (${data.recipient.handle}) · ${data.recipient.countryName} · ${data.recipient.accountAgeDays} días · ${data.recipient.tierLabel}`,
    `   Monto:        USD ${data.amountUsdc.toLocaleString('en-US')} USDC`,
    `   Concepto:     "${data.concept}"`,
    '',
    '2. SEÑALES DE ALERTA Y EVIDENCIA EXPLICABLE',
    signalLines || '  Sin señales positivas registradas.',
    '',
    '3. ANÁLISIS DE RED Y VOLUMEN RELACIONADO',
    `   Operaciones conectadas: ${data.cluster.relatedTxCount}`,
    `   Volumen del cluster:    USD ${data.cluster.totalVolumeUsdc.toLocaleString('en-US')} USDC`,
    `   Nodos vinculados:       ${data.cluster.connectedHandles.join(', ')}`,
    '',
    '4. TRAZABILIDAD DE CONTROL HUMANO Y CUMPLIMIENTO',
    `   Estado del usuario:     ${data.verificationLabel}${data.verificationDocLabel ? ` (${data.verificationDocLabel})` : ''}`,
    `   Disposición analista:   ${data.analystLabel}`,
    '',
    'Documento generado automáticamente por beloShield · Segundo Cerebro AML (motor local, datos 100% sintéticos).',
  ].join('\n');
}
