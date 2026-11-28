import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Clock3,
  Globe2,
  Pause,
  Play,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AccountProfile,
  AnalyticsFilter,
  Transaction,
} from '../types/aml';
import { computeNetworkAnalytics } from '../engine/amlEngine';
import { FEE_COMPARISON } from '../data/mockNetwork';

interface AnalyticsViewProps {
  accounts: AccountProfile[];
  transactions: Transaction[];
  isLiveTrafficOn: boolean;
  onToggleLiveTraffic: () => void;
  onInspectTxInRadar: (txId: string, tab?: 'brain' | 'alerts' | 'webhook') => void;
  onOpenWallet: () => void;
}

const FILTER_OPTIONS: Array<{ id: AnalyticsFilter; label: string }> = [
  { id: 'all', label: 'Toda la red' },
  { id: 'clean', label: 'Sin fricción' },
  { id: 'risk', label: 'Alertas y AML' },
];

export function AnalyticsView({
  accounts,
  transactions,
  isLiveTrafficOn,
  onToggleLiveTraffic,
  onInspectTxInRadar,
  onOpenWallet,
}: AnalyticsViewProps) {
  const [filter, setFilter] = useState<AnalyticsFilter>('all');
  const [selectedBandId, setSelectedBandId] = useState<string | null>(null);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const txMap = useMemo(
    () => new Map(transactions.map((t) => [t.id, t])),
    [transactions],
  );

  const filteredTxs = useMemo(() => {
    if (filter === 'clean') {
      return transactions.filter(
        (tx) =>
          tx.evaluation.decision === 'APPROVE_ZERO_FRICTION' &&
          tx.verificationStatus !== 'cancelled_by_user',
      );
    }
    if (filter === 'risk') {
      return transactions.filter(
        (tx) =>
          tx.evaluation.score >= 35 ||
          tx.verificationStatus === 'cancelled_by_user',
      );
    }
    return transactions;
  }, [transactions, filter]);

  const analytics = useMemo(
    () => computeNetworkAnalytics(filteredTxs, accounts),
    [filteredTxs, accounts],
  );

  const maxBandCount = Math.max(
    1,
    ...analytics.riskBands.map((b) => b.count),
  );
  const maxCorridorVol = Math.max(
    1,
    ...analytics.corridors.map((c) => c.volumeUsdc),
  );
  const maxRiskRuleCount = Math.max(
    1,
    ...analytics.riskRules.map((r) => r.count),
  );
  const maxTrustRuleCount = Math.max(
    1,
    ...analytics.trustRules.map((r) => r.count),
  );

  const selectedBand = useMemo(
    () =>
      analytics.riskBands.find((b) => b.id === selectedBandId) ?? null,
    [analytics.riskBands, selectedBandId],
  );

  const donutSegments = useMemo(() => {
    const total = Math.max(1, analytics.totalTxCount);
    const items = [
      {
        id: 'clean',
        label: 'Aprobados sin fricción',
        count: analytics.decisionBreakdown.zeroFriction,
        color: '#00E599',
        dotClass: 'bg-[#00E599]',
      },
      {
        id: 'cancelled',
        label: 'Estafas canceladas',
        count: analytics.decisionBreakdown.cancelledScam,
        color: '#5D18D1',
        dotClass: 'bg-[#5D18D1]',
      },
      {
        id: 'warn',
        label: 'Alerta preventiva',
        count: analytics.decisionBreakdown.humanWarning,
        color: '#F59E0B',
        dotClass: 'bg-[#F59E0B]',
      },
      {
        id: 'aml',
        label: 'Verificación 1-Paso AML',
        count: analytics.decisionBreakdown.progressiveVerify,
        color: '#E11D48',
        dotClass: 'bg-[#E11D48]',
      },
    ];

    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return items.map((item) => {
      const length =
        analytics.totalTxCount > 0 ? (item.count / total) * circumference : 0;
      const pct =
        analytics.totalTxCount > 0
          ? Math.round((item.count / total) * 100)
          : 0;
      const seg = {
        ...item,
        pct,
        circumference,
        length,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [analytics.decisionBreakdown, analytics.totalTxCount]);

  return (
    <div className="min-w-0 space-y-6">
      {/* Top Filter & Live Traffic Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#ECECEC] bg-white px-5 py-3.5">
        <div>
          <h2 className="text-sm font-bold tracking-[-0.02em] text-black">
            Estadísticas de Red &amp; Rendimiento AML
          </h2>
          <p className="text-xs text-[#666666]">
            Métricas en tiempo real sobre corredores LATAM, inclusión financiera y riesgo pre-transacción
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-full bg-[#F5F5F5] p-1"
            role="group"
            aria-label="Filtrar métricas de red"
          >
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={filter === opt.id}
                onClick={() => {
                  setFilter(opt.id);
                  setSelectedBandId(null);
                }}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                  filter === opt.id
                    ? 'bg-black text-white'
                    : 'text-[#545454] hover:text-black'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleLiveTraffic}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              isLiveTrafficOn
                ? 'bg-[#5D18D1] text-white'
                : 'border border-[#E5E5E5] bg-[#FAFAFA] text-black hover:border-[#5D18D1]'
            }`}
          >
            {isLiveTrafficOn ? (
              <>
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#00E599]" />
                <Pause className="h-3.5 w-3.5" />
                Pausar tráfico LATAM
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-[#5D18D1]" />
                Simular tráfico LATAM en vivo
              </>
            )}
          </button>
        </div>
      </div>

      {/* Hero Belo Gradient Summary */}
      <section className="belo-gradient-dark rounded-[24px] p-5 text-white sm:p-6">
        <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
          <div className="space-y-2 lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.07em] text-[#00E599]">
              <BarChart3 className="h-3.5 w-3.5" />
              Resumen operativo · {analytics.totalTxCount} operaciones evaluadas
            </span>
            <p className="text-3xl font-extrabold tracking-[-0.04em] text-white tabular-nums sm:text-4xl">
              ${analytics.totalVolumeUsdc.toLocaleString('en-US', {
                maximumFractionDigits: 0,
              })}{' '}
              <span className="text-base font-semibold text-[#D6D3E8] sm:text-lg">
                USDC en red
              </span>
            </p>
            <p className="text-xs text-[#D6D3E8]">
              Incluye liquidaciones en vivo, retenciones preventivas y montos cancelados por el usuario sin intervención autónoma.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-6">
            <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D6D3E8]">
                Ahorro vs 6.8%
              </span>
              <p className="mt-1 text-xl font-extrabold text-[#00E599] tabular-nums">
                ${analytics.totalFeeSavingsUsdc.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </p>
              <span className="text-[11px] text-white/75">
                Comisión belo {(FEE_COMPARISON.beloShieldFeePct * 100).toFixed(1)}%
              </span>
            </div>

            <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D6D3E8]">
                Volumen liquidado
              </span>
              <p className="mt-1 text-xl font-extrabold text-white tabular-nums">
                ${analytics.settledVolumeUsdc.toLocaleString('en-US', {
                  maximumFractionDigits: 0,
                })}
              </p>
              <span className="text-[11px] text-white/75">
                Retenido: ${analytics.heldVolumeUsdc.toLocaleString('en-US', {
                  maximumFractionDigits: 0,
                })}
              </span>
            </div>

            <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D6D3E8]">
                Latencia p50 / p95
              </span>
              <p className="mt-1 text-xl font-extrabold text-white tabular-nums">
                {analytics.p50LatencyMs}{' '}
                <span className="text-xs font-semibold text-[#D6D3E8]">
                  / {analytics.p95LatencyMs} ms
                </span>
              </p>
              <span className="text-[11px] text-[#00E599]">
                SLA &lt; 220 ms activo
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Compact KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Tasa Sin Fricción
            </span>
            <TrendingUp className="h-4 w-4 text-[#00A870]" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            {analytics.adaptiveApprovalRatePct}%
          </p>
          <p className="mt-1 text-xs font-semibold text-[#065F46] tabular-nums">
            {analytics.approvalLiftPts >= 0 ? `+${analytics.approvalLiftPts}` : analytics.approvalLiftPts} pp vs reglas tradicionales ({analytics.traditionalApprovalRatePct}%)
          </p>
        </div>

        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Falsos Positivos Evitados
            </span>
            <UserCheck className="h-4 w-4 text-[#5D18D1]" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            {analytics.traditionalFalsePositives}
          </p>
          <p className="mt-1 text-xs text-[#545454]">
            Pagos legítimos salvados de bloqueos estáticos
          </p>
        </div>

        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Dinero Protegido
            </span>
            <ShieldCheck className="h-4 w-4 text-[#D97706]" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            ${analytics.protectedVolumeUsdc.toLocaleString('en-US')}{' '}
            <span className="text-base font-semibold text-[#666666]">USDC</span>
          </p>
          <p className="mt-1 text-xs text-[#545454]">
            Cancelado por control humano · 0 agentes autónomos
          </p>
        </div>

        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Latencia Promedio
            </span>
            <Clock3 className="h-4 w-4 text-[#5D18D1]" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            {analytics.avgLatencyMs}{' '}
            <span className="text-base font-semibold text-[#666666]">ms</span>
          </p>
          <p className="mt-1 text-xs text-[#545454]">
            Motor local determinístico · 0 API keys externas
          </p>
        </div>
      </div>

      {/* Row 2: Risk Score Histogram + Decision Donut & Policy Comparison */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: SVG Score Distribution Histogram */}
        <section className="min-w-0 rounded-[24px] border border-[#ECECEC] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold tracking-[-0.02em] text-black">
                Distribución de Scores de Riesgo
              </h3>
              <p className="text-xs text-[#666666]">
                Toca cualquier barra para inspeccionar operaciones en esa banda
              </p>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-semibold">
              <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[#B45309]">
                ≥ 35 Alerta preventiva
              </span>
              <span className="rounded-full bg-[#FFE4E8] px-2.5 py-0.5 text-[#BE123C]">
                ≥ 72 Verificación 1-Paso
              </span>
            </div>
          </div>

          <div className="rounded-[18px] border border-[#F0F0F0] bg-[#FAFAFA] p-4">
            <svg
              viewBox="0 0 560 220"
              className="h-auto w-full select-none"
              role="img"
              aria-label="Histograma de distribución de scores de riesgo"
            >
              {/* Horizontal subtle guide lines */}
              {[40, 85, 130, 175].map((y) => (
                <line
                  key={y}
                  x1="20"
                  y1={y}
                  x2="540"
                  y2={y}
                  stroke="#E8E8EC"
                  strokeDasharray="3 4"
                  strokeWidth="1"
                />
              ))}

              {/* Threshold divider at x=230 (between band 20-34 and 35-54) */}
              <line
                x1="230"
                y1="16"
                x2="230"
                y2="180"
                stroke="#D97706"
                strokeDasharray="4 3"
                strokeWidth="1.2"
                opacity="0.65"
              />
              {/* Threshold divider at x=438 (between band 55-71 and 72-100) */}
              <line
                x1="438"
                y1="16"
                x2="438"
                y2="180"
                stroke="#E11D48"
                strokeDasharray="4 3"
                strokeWidth="1.2"
                opacity="0.65"
              />

              {analytics.riskBands.map((band, index) => {
                const slotWidth = 104;
                const barWidth = 64;
                const x = 22 + index * slotWidth + (slotWidth - barWidth) / 2;
                const maxBarHeight = 135;
                const height =
                  band.count > 0
                    ? Math.max(12, Math.round((band.count / maxBandCount) * maxBarHeight))
                    : 4;
                const y = 175 - height;
                const isSelected = selectedBandId === band.id;

                return (
                  <g
                    key={band.id}
                    className="cursor-pointer"
                    onClick={() =>
                      setSelectedBandId((prev) =>
                        prev === band.id ? null : band.id,
                      )
                    }
                  >
                    {isSelected && (
                      <rect
                        x={x - 6}
                        y={22}
                        width={barWidth + 12}
                        height={158}
                        rx="14"
                        fill="#5D18D1"
                        opacity="0.08"
                      />
                    )}
                    <text
                      x={x + barWidth / 2}
                      y={y - 8}
                      textAnchor="middle"
                      fill="#111111"
                      fontSize="13"
                      fontWeight="800"
                    >
                      {band.count}
                    </text>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={height}
                      rx="10"
                      fill={band.color}
                      opacity={selectedBandId && !isSelected ? 0.45 : 1}
                    />
                    <text
                      x={x + barWidth / 2}
                      y={195}
                      textAnchor="middle"
                      fill="#111111"
                      fontSize="11"
                      fontWeight="700"
                    >
                      {band.rangeLabel}
                    </text>
                    <text
                      x={x + barWidth / 2}
                      y={210}
                      textAnchor="middle"
                      fill="#666666"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {band.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {selectedBand && (
            <div className="mt-3 rounded-[16px] border border-[#5D18D1]/25 bg-[#FAFAFA] p-3.5 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-black">
                  Banda {selectedBand.rangeLabel} ({selectedBand.label}) ·{' '}
                  {selectedBand.count} ops · $
                  {selectedBand.volumeUsdc.toLocaleString('en-US')} USDC
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBandId(null)}
                  className="text-[11px] font-semibold text-[#5D18D1] hover:underline"
                >
                  Ocultar
                </button>
              </div>
              {selectedBand.txIds.length === 0 ? (
                <p className="text-[#666666]">
                  No hay transacciones en esta banda con el filtro actual.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {selectedBand.txIds.slice(0, 4).map((id) => {
                    const tx = txMap.get(id);
                    if (!tx) return null;
                    const s = accountMap.get(tx.senderId)?.handle ?? tx.senderId;
                    const r =
                      accountMap.get(tx.recipientId)?.handle ?? tx.recipientId;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#ECECEC] bg-white px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-black">
                            {s} → {r}
                          </p>
                          <p className="text-[11px] text-[#666666] tabular-nums">
                            {tx.id} · ${tx.amountUsdc} USDC · Score{' '}
                            {tx.evaluation.score}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspectTxInRadar(
                              tx.id,
                              tx.evaluation.score >= 35 ? 'alerts' : 'brain',
                            )
                          }
                          className="shrink-0 rounded-full bg-[#5D18D1]/10 px-2.5 py-1 text-[10px] font-bold text-[#5D18D1] hover:bg-[#5D18D1] hover:text-white"
                        >
                          Inspeccionar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Decision Donut & Policy Comparison */}
        <section className="min-w-0 rounded-[24px] border border-[#ECECEC] bg-white p-5 lg:col-span-5">
          <h3 className="text-sm font-bold tracking-[-0.02em] text-black">
            Decisiones y Control Humano
          </h3>
          <p className="mt-0.5 text-xs text-[#666666]">
            Balance entre fricción cero y mitigación sin congelar cuentas
          </p>

          <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative h-36 w-36 shrink-0">
              <svg
                viewBox="0 0 144 144"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label="Distribución de decisiones beloShield"
              >
                <circle
                  cx="72"
                  cy="72"
                  r="56"
                  fill="none"
                  stroke="#F1F1F4"
                  strokeWidth="18"
                />
                {donutSegments.map(
                  (seg) =>
                    seg.length > 0 && (
                      <circle
                        key={seg.id}
                        cx="72"
                        cy="72"
                        r="56"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="18"
                        strokeDasharray={`${seg.length} ${seg.circumference}`}
                        strokeDashoffset={seg.dashOffset}
                      />
                    ),
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold tracking-tight text-black tabular-nums">
                  {analytics.totalTxCount}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#666666]">
                  Evaluadas
                </span>
              </div>
            </div>

            <div className="w-full space-y-2 text-xs">
              {donutSegments.map((seg) => (
                <div
                  key={seg.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#FAFAFA] px-3 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${seg.dotClass}`}
                    />
                    <span className="truncate font-medium text-[#343535]">
                      {seg.label}
                    </span>
                  </div>
                  <span className="shrink-0 font-bold text-black tabular-nums">
                    {seg.count}{' '}
                    <span className="text-[11px] font-medium text-[#666666]">
                      ({seg.pct}%)
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Policy Comparison Bars */}
          <div className="mt-5 space-y-3 border-t border-[#F0F0F0] pt-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-black">
                Aprobación: beloShield vs Reglas Tradicionales
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#5D18D1]">
                  beloShield Adaptativo
                </span>
                <span className="font-bold text-black tabular-nums">
                  {analytics.adaptiveZeroFrictionCount}/{analytics.totalTxCount} ({analytics.adaptiveApprovalRatePct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F1F4]">
                <div
                  className="h-full rounded-full bg-[#5D18D1] transition-all duration-300"
                  style={{ width: `${analytics.adaptiveApprovalRatePct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#666666]">
                  Regla Estática Bancaria
                </span>
                <span className="font-bold text-[#BE123C] tabular-nums">
                  {analytics.traditionalZeroFrictionCount}/{analytics.totalTxCount} ({analytics.traditionalApprovalRatePct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F1F4]">
                <div
                  className="h-full rounded-full bg-[#BE123C]/75 transition-all duration-300"
                  style={{ width: `${analytics.traditionalApprovalRatePct}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Corridors Volume/Risk + Triggered Signals */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: LATAM Corridors Ranking */}
        <section className="min-w-0 rounded-[24px] border border-[#ECECEC] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold tracking-[-0.02em] text-black">
                <Globe2 className="h-4 w-4 text-[#5D18D1]" />
                Volumen y Riesgo por Corredor LATAM
              </h3>
              <p className="text-xs text-[#666666]">
                Rutas transfronterizas y domésticas ordenadas por monto USDC evaluado
              </p>
            </div>
            <span className="rounded-full bg-[#F5F5F5] px-3 py-1 text-[11px] font-semibold text-[#343535] tabular-nums">
              {analytics.corridors.length} corredores
            </span>
          </div>

          {analytics.corridors.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#666666]">
              Sin corredores disponibles para este filtro.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.corridors.slice(0, 7).map((item) => {
                const barPct = Math.max(
                  6,
                  Math.round((item.volumeUsdc / maxCorridorVol) * 100),
                );
                const isHighAvg = item.avgScore >= 60;
                const isMedAvg = item.avgScore >= 35 && !isHighAvg;

                return (
                  <div
                    key={item.corridor}
                    className="rounded-[16px] border border-[#F0F0F0] bg-[#FAFAFA] px-4 py-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-black">
                          {item.corridor}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#545454] border border-[#ECECEC] tabular-nums">
                          {item.count} {item.count === 1 ? 'envío' : 'envíos'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {item.feeSavingsUsdc > 0 && (
                          <span className="text-[11px] font-semibold text-[#065F46] tabular-nums">
                            -${item.feeSavingsUsdc.toFixed(0)} fee ahorrado
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                            isHighAvg
                              ? 'bg-[#FFE4E8] text-[#BE123C]'
                              : isMedAvg
                                ? 'bg-[#FEF3C7] text-[#B45309]'
                                : 'bg-[#EBFBF5] text-[#065F46]'
                          }`}
                        >
                          Score prom. {item.avgScore}
                        </span>
                        <span className="font-bold text-black tabular-nums">
                          ${item.volumeUsdc.toLocaleString('en-US')}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E8E8EE]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isHighAvg
                            ? 'bg-[#E11D48]'
                            : isMedAvg
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#5D18D1]'
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Top Triggered Rules (AML vs Trust) */}
        <section className="min-w-0 rounded-[24px] border border-[#ECECEC] bg-white p-5 lg:col-span-5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold tracking-[-0.02em] text-black">
            <Activity className="h-4 w-4 text-[#5D18D1]" />
            Señales del Motor Determinístico
          </h3>
          <p className="mt-0.5 text-xs text-[#666666]">
            Reglas de alerta AML frente a señales de inclusión y confianza
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#BE123C]">
                Alertas AML detectadas (+puntos)
              </span>
              {analytics.riskRules.length === 0 ? (
                <p className="rounded-xl bg-[#FAFAFA] px-3 py-2 text-xs text-[#666666]">
                  Sin señales de riesgo en el subconjunto seleccionado.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {analytics.riskRules.map((rule) => {
                    const widthPct = Math.max(
                      8,
                      Math.round((rule.count / maxRiskRuleCount) * 100),
                    );
                    return (
                      <div key={rule.code} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-[#1E1E24]">
                            {rule.label}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-bold text-[#BE123C] tabular-nums">
                            {rule.count}x · +{rule.avgPoints}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#FFF1F2]">
                          <div
                            className="h-full rounded-full bg-[#E11D48]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-[#F0F0F0] pt-4">
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#065F46]">
                Bonos de inclusión y confianza (-puntos)
              </span>
              {analytics.trustRules.length === 0 ? (
                <p className="rounded-xl bg-[#FAFAFA] px-3 py-2 text-xs text-[#666666]">
                  Sin señales de confianza en el subconjunto seleccionado.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {analytics.trustRules.map((rule) => {
                    const widthPct = Math.max(
                      8,
                      Math.round((rule.count / maxTrustRuleCount) * 100),
                    );
                    return (
                      <div key={rule.code} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-[#1E1E24]">
                            {rule.label}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-bold text-[#065F46] tabular-nums">
                            {rule.count}x · {rule.avgPoints}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBFBF5]">
                          <div
                            className="h-full rounded-full bg-[#00C484]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Row 4: Financial Inclusion by Account Tier */}
      <section className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold tracking-[-0.02em] text-black">
              <Users className="h-4 w-4 text-[#5D18D1]" />
              Inclusión por Tipo de Cuenta Destino
            </h3>
            <p className="text-xs text-[#666666]">
              Desempeño por nivel de bancarización e historial en beloShield
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWallet}
            className="inline-flex items-center gap-1.5 rounded-full bg-black px-4 py-2 text-xs font-semibold text-white transition hover:opacity-85"
          >
            Probar envío en Billetera
            <ArrowRight className="h-3.5 w-3.5 text-[#00E599]" />
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {analytics.tierStats.map((item) => (
            <div
              key={item.tier}
              className="rounded-[18px] border border-[#ECECEC] bg-[#FAFAFA] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-black">{item.label}</span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#545454] border border-[#ECECEC] tabular-nums">
                  {item.accountCount} cuentas
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-[#ECECEC] bg-white px-2 py-2">
                  <span className="block text-[10px] font-semibold uppercase text-[#666666]">
                    Volumen
                  </span>
                  <span className="mt-0.5 block text-xs font-extrabold text-black tabular-nums">
                    ${item.volumeUsdc.toLocaleString('en-US', {
                      maximumFractionDigits: 0,
                    })}
                  </span>
                </div>
                <div className="rounded-xl border border-[#ECECEC] bg-white px-2 py-2">
                  <span className="block text-[10px] font-semibold uppercase text-[#666666]">
                    0 Fricción
                  </span>
                  <span className="mt-0.5 block text-xs font-extrabold text-[#065F46] tabular-nums">
                    {item.zeroFrictionRatePct}%
                  </span>
                </div>
                <div className="rounded-xl border border-[#ECECEC] bg-white px-2 py-2">
                  <span className="block text-[10px] font-semibold uppercase text-[#666666]">
                    Score
                  </span>
                  <span
                    className={`mt-0.5 block text-xs font-extrabold tabular-nums ${
                      item.avgScore >= 60
                        ? 'text-[#BE123C]'
                        : item.avgScore >= 35
                          ? 'text-[#B45309]'
                          : 'text-[#065F46]'
                    }`}
                  >
                    {item.avgScore}/100
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
