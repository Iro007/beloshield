import { useMemo, useState } from 'react';
import { Filter, GitBranch } from 'lucide-react';
import type { AccountProfile, Transaction } from '../types/aml';

type GraphFilter = 'all' | 'high_risk' | 'smurfing' | 'mules' | 'clean';

interface NetworkGraphProps {
  accounts: AccountProfile[];
  transactions: Transaction[];
  highlightedAccountIds: string[];
  highlightedTxIds: string[];
  selectedAccountId: string | null;
  selectedTxId: string | null;
  onSelectAccount: (accountId: string) => void;
  onSelectTx: (txId: string) => void;
}

const FILTER_OPTIONS: { id: GraphFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'high_risk', label: 'Riesgo Alto' },
  { id: 'smurfing', label: 'Smurfing' },
  { id: 'mules', label: 'Cuentas Mula' },
  { id: 'clean', label: 'Legítimos' },
];

export function NetworkGraph({
  accounts,
  transactions,
  highlightedAccountIds,
  highlightedTxIds,
  selectedAccountId,
  selectedTxId,
  onSelectAccount,
  onSelectTx,
}: NetworkGraphProps) {
  const [filter, setFilter] = useState<GraphFilter>('all');
  const [hoveredAccountId, setHoveredAccountId] = useState<string | null>(null);
  const [showAllAmounts, setShowAllAmounts] = useState(false);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  // BFS connectivity count over the full graph
  const connectedCount = useMemo(() => {
    if (accounts.length === 0) return 0;
    const adj = new Map<string, Set<string>>();
    for (const acc of accounts) adj.set(acc.id, new Set());
    for (const tx of transactions) {
      adj.get(tx.senderId)?.add(tx.recipientId);
      adj.get(tx.recipientId)?.add(tx.senderId);
    }
    const visited = new Set<string>([accounts[0].id]);
    const queue = [accounts[0].id];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const next of adj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return visited.size;
  }, [accounts, transactions]);

  const visibleTxs = useMemo(() => {
    return transactions.filter((tx) => {
      if (filter === 'all') return true;
      if (filter === 'high_risk') return tx.evaluation.score >= 35;
      if (filter === 'smurfing') {
        return tx.evaluation.triggeredRules.some(
          (r) => r.code === 'SMURFING_THRESHOLD' || r.code === 'CORRIDOR_HOPPING',
        );
      }
      if (filter === 'mules') {
        return tx.evaluation.triggeredRules.some(
          (r) =>
            r.code === 'MULE_FAN_IN' || r.code === 'SCAM_SOCIAL_ENGINEERING',
        );
      }
      return tx.evaluation.decision === 'APPROVE_ZERO_FRICTION';
    });
  }, [transactions, filter]);

  const activeNodeIds = useMemo(() => {
    if (filter === 'all') return new Set(accounts.map((a) => a.id));
    const ids = new Set<string>();
    for (const tx of visibleTxs) {
      ids.add(tx.senderId);
      ids.add(tx.recipientId);
    }
    return ids;
  }, [accounts, visibleTxs, filter]);

  const accountMaxRisk = useMemo(() => {
    const map = new Map<string, number>();
    for (const acc of accounts) map.set(acc.id, 10);
    for (const tx of transactions) {
      map.set(
        tx.senderId,
        Math.max(map.get(tx.senderId) ?? 0, tx.evaluation.score),
      );
      map.set(
        tx.recipientId,
        Math.max(map.get(tx.recipientId) ?? 0, tx.evaluation.score),
      );
    }
    return map;
  }, [accounts, transactions]);

  const focusAccountId = hoveredAccountId ?? selectedAccountId;

  const focusNeighborIds = useMemo(() => {
    if (!focusAccountId) return new Set<string>();
    const set = new Set<string>([focusAccountId]);
    for (const tx of visibleTxs) {
      if (tx.senderId === focusAccountId) set.add(tx.recipientId);
      if (tx.recipientId === focusAccountId) set.add(tx.senderId);
    }
    return set;
  }, [focusAccountId, visibleTxs]);

  const edgeBuckets = useMemo(() => {
    const counts = new Map<string, number>();
    const indexByTx = new Map<string, { idx: number; total: number }>();

    for (const tx of visibleTxs) {
      const key = `${tx.senderId}->${tx.recipientId}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const seen = new Map<string, number>();
    for (const tx of visibleTxs) {
      const key = `${tx.senderId}->${tx.recipientId}`;
      const idx = seen.get(key) ?? 0;
      seen.set(key, idx + 1);
      indexByTx.set(tx.id, { idx, total: counts.get(key) ?? 1 });
    }
    return indexByTx;
  }, [visibleTxs]);

  const getScoreColor = (score: number) => {
    if (score >= 70) return '#fb7185';
    if (score >= 35) return '#fbbf24';
    return '#00E599';
  };

  return (
    <div className="belo-gradient-dark min-w-0 rounded-[24px] border border-[#2A106E] p-4 text-white sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#5D18D1] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.07em] text-white">
              <GitBranch className="h-3 w-3 text-[#00E599]" />
              Red unificada · {connectedCount}/{accounts.length} cuentas conectadas
            </span>
          </div>
          <h3 className="mt-1.5 text-base font-bold tracking-[-0.03em] text-white">
            Grafo Unificado de Transacciones LATAM
          </h3>
          <p className="text-xs text-[#BDBDBE]">
            Pasa el cursor o toca cualquier nodo para trazar rutas; desliza lateralmente en móvil
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="mr-1 h-3.5 w-3.5 text-[#BDBDBE]" />
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                filter === opt.id
                  ? 'bg-[#5D18D1] text-white'
                  : 'bg-white/10 text-white/80 hover:bg-white/15'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowAllAmounts((v) => !v)}
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
              showAllAmounts
                ? 'border-[#00E599] bg-[#00E599]/15 text-[#00E599]'
                : 'border-white/20 bg-white/5 text-white/80 hover:bg-white/10'
            }`}
          >
            {showAllAmounts ? 'Ocultar montos' : 'Todos los montos'}
          </button>
        </div>
      </div>

      {/* Horizontal scroll wrapper keeps 390px mobile viewport intact */}
      <div className="relative w-full overflow-x-auto rounded-[18px] border border-white/15 bg-[#07011C]">
        <svg
          viewBox="0 0 920 500"
          className="h-auto w-full min-w-[620px] lg:min-w-0 select-none"
          role="img"
          aria-label="Grafo unificado interactivo de cuentas y transacciones LATAM"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setHoveredAccountId(null);
            }
          }}
        >
          <defs>
            <pattern
              id="grid-dots"
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1" fill="#24115C" />
            </pattern>
            <marker
              id="arrow-emerald"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#00E599" />
            </marker>
            <marker
              id="arrow-amber"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
            </marker>
            <marker
              id="arrow-rose"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fb7185" />
            </marker>
          </defs>

          <rect width="920" height="500" fill="url(#grid-dots)" />

          {/* Zone headers */}
          <text x="26" y="26" fill="#00E599" fontSize="10.5" fontWeight="700" opacity="0.82">
            ORIGEN LEGÍTIMO &amp; REMESAS
          </text>
          <text x="345" y="278" fill="#fbbf24" fontSize="10.5" fontWeight="700" opacity="0.82">
            PUENTES &amp; CUENTAS MULA
          </text>
          <text x="640" y="26" fill="#fb7185" fontSize="10.5" fontWeight="700" opacity="0.88">
            SMURFING &amp; CONSOLIDACIÓN OFFSHORE
          </text>

          {/* Edges */}
          {visibleTxs.map((tx) => {
            const from = accountMap.get(tx.senderId);
            const to = accountMap.get(tx.recipientId);
            if (!from || !to) return null;

            const bucket = edgeBuckets.get(tx.id) ?? { idx: 0, total: 1 };
            const baseCurve =
              bucket.total > 1
                ? (bucket.idx - (bucket.total - 1) / 2) * 38
                : 16;

            const dx = to.graphPosition.x - from.graphPosition.x;
            const dy = to.graphPosition.y - from.graphPosition.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;

            const cx = (from.graphPosition.x + to.graphPosition.x) / 2 + nx * baseCurve;
            const cy = (from.graphPosition.y + to.graphPosition.y) / 2 + ny * baseCurve;

            const strokeColor = getScoreColor(tx.evaluation.score);
            const markerId =
              tx.evaluation.score >= 70
                ? 'url(#arrow-rose)'
                : tx.evaluation.score >= 35
                  ? 'url(#arrow-amber)'
                  : 'url(#arrow-emerald)';

            const isSelected = selectedTxId === tx.id;
            const isHighlightedByBrain = highlightedTxIds.includes(tx.id);
            const isConnectedToFocus =
              focusAccountId !== null &&
              (tx.senderId === focusAccountId || tx.recipientId === focusAccountId);
            const isCancelled = tx.verificationStatus === 'cancelled_by_user';

            const dimmedByFocus =
              focusAccountId !== null && !isConnectedToFocus && !isSelected;
            const dimmedByBrain =
              focusAccountId === null &&
              highlightedTxIds.length > 0 &&
              !isHighlightedByBrain &&
              !isSelected;

            // Stagger parallel edge pills along t so they never collide when Todos los montos is active
            const tSlots = [0.34, 0.5, 0.66];
            const t = bucket.total > 1 ? tSlots[bucket.idx % tSlots.length] : 0.5;
            const oneMinusT = 1 - t;
            const labelX =
              oneMinusT * oneMinusT * from.graphPosition.x +
              2 * oneMinusT * t * cx +
              t * t * to.graphPosition.x;
            const labelY =
              oneMinusT * oneMinusT * from.graphPosition.y +
              2 * oneMinusT * t * cy +
              t * t * to.graphPosition.y;

            const pathD = `M ${from.graphPosition.x} ${from.graphPosition.y} Q ${cx} ${cy} ${to.graphPosition.x} ${to.graphPosition.y}`;

            const showPill =
              (showAllAmounts && (bucket.idx < 2 || isSelected || isConnectedToFocus)) ||
              isSelected ||
              isConnectedToFocus ||
              isHighlightedByBrain ||
              tx.isNewDemoTx;

            return (
              <g
                key={tx.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTx(tx.id);
                }}
                className="cursor-pointer"
              >
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="16"
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={
                    isSelected || isConnectedToFocus || isHighlightedByBrain
                      ? 3
                      : tx.isNewDemoTx
                        ? 2.4
                        : 1.65
                  }
                  strokeDasharray={
                    isCancelled
                      ? '5 4'
                      : tx.evaluation.score >= 35
                        ? '7 4'
                        : undefined
                  }
                  opacity={
                    dimmedByFocus || dimmedByBrain
                      ? 0.16
                      : isCancelled
                        ? 0.55
                        : 0.88
                  }
                  markerEnd={markerId}
                />
                {showPill && (
                  <g transform={`translate(${labelX}, ${labelY})`}>
                    <rect
                      x="-23"
                      y="-9"
                      width="46"
                      height="18"
                      rx="9"
                      fill="#0B0326"
                      stroke={
                        isSelected || isConnectedToFocus ? '#A78BFA' : strokeColor
                      }
                      strokeWidth="1.1"
                    />
                    <text
                      textAnchor="middle"
                      dy="3.5"
                      fontSize="9"
                      fontWeight="700"
                      fill="#ffffff"
                    >
                      ${tx.amountUsdc}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Account Nodes */}
          {accounts.map((acc) => {
            const isVisible = activeNodeIds.has(acc.id);
            const maxRisk = accountMaxRisk.get(acc.id) ?? 10;
            const ringColor = getScoreColor(maxRisk);
            const isSelected = selectedAccountId === acc.id;
            const isHovered = hoveredAccountId === acc.id;
            const isHighlightedByBrain = highlightedAccountIds.includes(acc.id);
            const isFocusRelated =
              focusAccountId === null || focusNeighborIds.has(acc.id);
            const isFlagged = maxRisk >= 70 || acc.role === 'suspect_mule';

            const opacity = !isVisible
              ? 0.18
              : focusAccountId !== null && !isFocusRelated
                ? 0.28
                : focusAccountId === null &&
                    highlightedAccountIds.length > 0 &&
                    !isHighlightedByBrain &&
                    !isSelected
                  ? 0.42
                  : 1;

            return (
              <g
                key={acc.id}
                transform={`translate(${acc.graphPosition.x}, ${acc.graphPosition.y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAccount(acc.id);
                }}
                onMouseEnter={() => setHoveredAccountId(acc.id)}
                onMouseLeave={() => setHoveredAccountId(null)}
                className="cursor-pointer transition-opacity"
                opacity={opacity}
              >
                {(isFlagged || isHighlightedByBrain || isHovered) && isVisible && (
                  <circle
                    r="23"
                    fill="none"
                    stroke={
                      isHighlightedByBrain || isHovered ? '#A78BFA' : ringColor
                    }
                    strokeWidth="2"
                    className="animate-pulse-ring"
                  />
                )}

                {(isSelected || isHovered) && (
                  <circle
                    r="25"
                    fill="none"
                    stroke="#A78BFA"
                    strokeWidth="2.5"
                  />
                )}

                <circle
                  r="17.5"
                  fill="#0F052D"
                  stroke={ringColor}
                  strokeWidth={
                    isHighlightedByBrain || isSelected || isHovered ? 3.2 : 2.2
                  }
                />

                <text
                  textAnchor="middle"
                  dy="4"
                  fontSize="10"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {acc.country}
                </text>

                <g transform="translate(0, 28)">
                  <rect
                    x="-53"
                    y="-8"
                    width="106"
                    height="16.5"
                    rx="8"
                    fill="#0B0326"
                    fillOpacity="0.93"
                    stroke={isSelected || isHovered ? '#A78BFA' : '#341B7A'}
                    strokeWidth="0.9"
                  />
                  <text
                    textAnchor="middle"
                    dy="3.3"
                    fontSize="9.2"
                    fontWeight="600"
                    fill={
                      isHighlightedByBrain || isSelected || isHovered
                        ? '#00E599'
                        : '#E2E8F0'
                    }
                  >
                    {acc.handle}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#D6D3E8]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#00E599]" />
            Legítimo / 0 Fricción (&lt;35)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]" />
            Alerta Preventiva / Mula (35–69)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#fb7185]" />
            Riesgo Crítico AML (≥70)
          </span>
        </div>
        <span className="text-[11px] text-[#BDBDBE]">
          {connectedCount === accounts.length
            ? 'Todas las cuentas unidas en una sola red conectada'
            : `${connectedCount} de ${accounts.length} cuentas en el componente principal`}
        </span>
      </div>
    </div>
  );
}
