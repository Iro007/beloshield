import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  Brain,
  CheckCircle,
  Clock3,
  Code2,
  Copy,
  FileText,
  Pause,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
} from 'lucide-react';
import type {
  AccountProfile,
  AnalystStatus,
  BrainResponse,
  Transaction,
} from '../types/aml';
import {
  buildWebhookPayload,
  compareTraditionalPolicy,
  computeKpis,
} from '../engine/amlEngine';
import { QUICK_BRAIN_CHIPS, querySecondBrain } from '../engine/secondBrain';
import { COUNTRY_META } from '../data/mockNetwork';
import { NetworkGraph } from './NetworkGraph';

interface ComplianceRadarViewProps {
  accounts: AccountProfile[];
  transactions: Transaction[];
  selectedAccountId: string | null;
  selectedTxId: string | null;
  rightTab: 'brain' | 'alerts' | 'webhook';
  onChangeRightTab: (tab: 'brain' | 'alerts' | 'webhook') => void;
  isLiveTrafficOn: boolean;
  onToggleLiveTraffic: () => void;
  onSelectAccount: (accountId: string | null) => void;
  onSelectTx: (txId: string | null) => void;
  onUpdateAnalystStatus: (txId: string, status: AnalystStatus) => void;
  onOpenRosModal: (txId: string) => void;
}

interface ChatEntry {
  id: string;
  query: string;
  response: BrainResponse;
}

export function ComplianceRadarView({
  accounts,
  transactions,
  selectedAccountId,
  selectedTxId,
  rightTab,
  onChangeRightTab,
  isLiveTrafficOn,
  onToggleLiveTraffic,
  onSelectAccount,
  onSelectTx,
  onUpdateAnalystStatus,
  onOpenRosModal,
}: ComplianceRadarViewProps) {
  const [traditionalMode, setTraditionalMode] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>(() => [
    {
      id: 'welcome-brain',
      query: 'Resumen ejecutivo de red LATAM',
      response: querySecondBrain('resumen general', accounts, transactions),
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const isFirstMountRef = useRef(true);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatHistory.length]);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const txMap = useMemo(
    () => new Map(transactions.map((t) => [t.id, t])),
    [transactions],
  );

  const kpis = useMemo(
    () => computeKpis(transactions, accounts),
    [transactions, accounts],
  );

  const policyComparison = useMemo(
    () => compareTraditionalPolicy(transactions, accounts),
    [transactions, accounts],
  );

  const alertQueue = useMemo(
    () =>
      [...transactions]
        .filter((tx) => tx.evaluation.score >= 35)
        .sort((a, b) => {
          const aOpen =
            a.analystStatus === 'open' &&
            a.verificationStatus !== 'cancelled_by_user'
              ? 1
              : 0;
          const bOpen =
            b.analystStatus === 'open' &&
            b.verificationStatus !== 'cancelled_by_user'
              ? 1
              : 0;
          if (bOpen !== aOpen) return bOpen - aOpen;
          return b.evaluation.score - a.evaluation.score;
        }),
    [transactions],
  );

  const activeBrainResponse = chatHistory[chatHistory.length - 1]?.response;
  const highlightedAccountIds =
    rightTab === 'brain' && activeBrainResponse
      ? activeBrainResponse.highlightedAccountIds
      : [];
  const highlightedTxIds =
    rightTab === 'brain' && activeBrainResponse
      ? activeBrainResponse.highlightedTxIds
      : [];

  const selectedTx = useMemo(
    () => transactions.find((tx) => tx.id === selectedTxId) ?? null,
    [transactions, selectedTxId],
  );
  const selectedAccount = useMemo(
    () => accounts.find((acc) => acc.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId],
  );

  const webhookTargetTx =
    selectedTx ?? transactions[transactions.length - 1] ?? null;

  const webhookPayload = useMemo(() => {
    if (!webhookTargetTx) return null;
    return buildWebhookPayload(webhookTargetTx, accounts);
  }, [webhookTargetTx, accounts]);

  const runBrainQuery = (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    const response = querySecondBrain(trimmed, accounts, transactions);
    setChatHistory((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}`,
        query: trimmed,
        response,
      },
    ]);
    setChatInput('');
    onChangeRightTab('brain');
  };

  const curlCommand = webhookPayload
    ? [
        `curl -X POST ${webhookPayload.endpoint}`,
        `-H "Content-Type: application/json"`,
        `-d '${JSON.stringify(webhookPayload.request).replaceAll("'", "'\"'\"'")}'`,
      ].join(' \\\n  ')
    : '';

  const copyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyFeedback(`${label} copiado al portapapeles`);
      setTimeout(() => setCopyFeedback(''), 2200);
    } catch {
      setCopyFeedback('No se pudo copiar automáticamente; selecciona el texto manualmente.');
    }
  };

  const getMetricToneClass = (tone: 'neutral' | 'good' | 'warn' | 'bad' = 'neutral') => {
    if (tone === 'good') return 'text-[#065F46]';
    if (tone === 'warn') return 'text-[#B45309]';
    if (tone === 'bad') return 'text-[#BE123C]';
    return 'text-black';
  };

  return (
    <div className="min-w-0 space-y-6">
      {/* Top Radar Action Strip + Policy Mode + Live Traffic */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#ECECEC] bg-white px-5 py-3.5">
        <div>
          <h2 className="text-sm font-bold tracking-[-0.02em] text-black">
            Centro de Cumplimiento &amp; Segundo Cerebro AML
          </h2>
          <p className="text-xs text-[#666666]">
            Pre-evaluación en tiempo real antes de liquidar cada transferencia $belotag
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-full bg-[#F5F5F5] p-1"
            role="group"
            aria-label="Comparador de motor de riesgo"
          >
            <button
              type="button"
              aria-pressed={!traditionalMode}
              onClick={() => setTraditionalMode(false)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                !traditionalMode
                  ? 'bg-[#5D18D1] text-white'
                  : 'text-[#545454] hover:text-black'
              }`}
            >
              beloShield Adaptativo
            </button>
            <button
              type="button"
              aria-pressed={traditionalMode}
              onClick={() => setTraditionalMode(true)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                traditionalMode
                  ? 'bg-black text-white'
                  : 'text-[#545454] hover:text-black'
              }`}
            >
              Reglas Tradicionales
            </button>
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

      {/* Traditional Static Policy Comparison Banner */}
      {traditionalMode && (
        <section
          aria-live="polite"
          className="rounded-[20px] border border-[#FECDD3] bg-[#FFF8F9] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-block rounded-full bg-[#BE123C] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white">
                Simulación de banca / fintech tradicional
              </span>
              <p className="mt-1.5 text-xs font-semibold text-[#881337]">
                Sin contexto recurrente ni inclusión para no bancarizados, un motor estático bloquearía{' '}
                <strong className="tabular-nums">
                  {policyComparison.traditionalFalsePositives} pagos legítimos
                </strong>{' '}
                (como remesas a $mama.carmen o cobros freelance).
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#BE123C] border border-[#FECDD3] tabular-nums">
              {policyComparison.traditionalZeroFriction} vs {policyComparison.adaptiveZeroFriction} aprobados
            </span>
          </div>

          {policyComparison.blockedCleanTxs.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {policyComparison.blockedCleanTxs.slice(0, 4).map((item) => (
                <div
                  key={item.txId}
                  className="rounded-xl border border-[#FECDD3]/80 bg-white px-3 py-2 text-[11px]"
                >
                  <div className="flex items-center justify-between font-bold text-black">
                    <span className="font-mono text-[#BE123C]">{item.txId}</span>
                    <span className="tabular-nums">${item.amountUsdc}</span>
                  </div>
                  <p className="mt-0.5 truncate font-semibold text-[#343535]">
                    {item.route}
                  </p>
                  <p className="mt-0.5 text-[#666666]">{item.reason}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Pagos Sin Fricción
            </span>
            <UserCheck
              className={`h-4 w-4 ${traditionalMode ? 'text-[#E11D48]' : 'text-[#00A870]'}`}
            />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            {traditionalMode
              ? policyComparison.traditionalZeroFriction
              : kpis.zeroFrictionCount}
          </p>
          <p
            className={`mt-1 text-xs font-medium tabular-nums ${
              traditionalMode ? 'text-[#BE123C]' : 'text-[#065F46]'
            }`}
          >
            {traditionalMode
              ? `${policyComparison.traditionalFalsePositives} falsos positivos bloqueados`
              : `${kpis.falsePositivesPrevented} falsos positivos evitados`}
          </p>
        </div>

        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Estafas Prevenidas
            </span>
            <ShieldCheck className="h-4 w-4 text-[#D97706]" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            ${kpis.scamsBlockedUsdc.toLocaleString('en-US')}{' '}
            <span className="text-base font-semibold text-[#666666]">USDC</span>
          </p>
          <p className="mt-1 text-xs text-[#545454]">
            Protegidos con control humano pre-envío
          </p>
        </div>

        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Alertas AML Activas
            </span>
            <AlertOctagon className="h-4 w-4 text-[#E11D48]" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            {kpis.activeAmlAlerts}
          </p>
          <p className="mt-1 text-xs font-medium text-[#BE123C]">
            Smurfing, triangulación y mulas P2P
          </p>
        </div>

        <div className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
              Latencia SLA Estimada
            </span>
            <Clock3 className="h-4 w-4 text-[#5D18D1]" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-[-0.04em] text-black tabular-nums">
            {kpis.avgLatencyMs}{' '}
            <span className="text-base font-semibold text-[#666666]">ms</span>
          </p>
          <p className="mt-1 text-xs text-[#545454]">
            100% determinístico · 0 API keys externas
          </p>
        </div>
      </div>

      {/* Main Split: Left Graph + Inspector | Right Tabs */}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <NetworkGraph
            accounts={accounts}
            transactions={transactions}
            highlightedAccountIds={highlightedAccountIds}
            highlightedTxIds={highlightedTxIds}
            selectedAccountId={selectedAccountId}
            selectedTxId={selectedTxId}
            onSelectAccount={(id) => {
              onSelectAccount(id);
              onSelectTx(null);
            }}
            onSelectTx={(id) => {
              onSelectTx(id);
              onSelectAccount(null);
            }}
          />

          {(selectedTx || selectedAccount) && (
            <div className="rounded-[24px] border border-[#5D18D1]/30 bg-white p-5">
              {selectedTx ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#5D18D1]">
                        {selectedTx.id}
                      </span>
                      <h4 className="text-sm font-bold text-black">
                        {accountMap.get(selectedTx.senderId)?.handle} (
                        {selectedTx.fromCountry}) →{' '}
                        {accountMap.get(selectedTx.recipientId)?.handle} (
                        {selectedTx.toCountry}) · ${selectedTx.amountUsdc} USDC
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#F5F5F5] px-3 py-1 text-xs font-bold text-black tabular-nums">
                        Score {selectedTx.evaluation.score}/100
                      </span>
                      {selectedTx.evaluation.score >= 35 && (
                        <button
                          type="button"
                          onClick={() => onOpenRosModal(selectedTx.id)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-black px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-85"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#00E599]" />
                          Borrador ROS/SAR
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#545454]">
                    {selectedTx.evaluation.analystSummary}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTx.evaluation.triggeredRules.map((r) => (
                      <span
                        key={r.code}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          r.points < 0
                            ? 'bg-[#EBFBF5] text-[#065F46]'
                            : 'bg-[#FFF1F2] text-[#BE123C]'
                        }`}
                      >
                        {r.label} ({r.points > 0 ? `+${r.points}` : r.points})
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                selectedAccount && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-[#5D18D1]">
                          {COUNTRY_META[selectedAccount.country].countryName} ·{' '}
                          {selectedAccount.accountAgeDays === 1
                            ? '1 día'
                            : `${selectedAccount.accountAgeDays} días`}
                        </span>
                        <h4 className="text-sm font-bold text-black">
                          {selectedAccount.handle} — {selectedAccount.name}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          runBrainQuery(`Analiza a ${selectedAccount.handle}`)
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#5D18D1] px-4 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
                      >
                        <Brain className="h-3.5 w-3.5" />
                        Preguntar al Segundo Cerebro
                      </button>
                    </div>
                    <p className="text-xs text-[#545454]">
                      {selectedAccount.description}
                    </p>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* Right Panel */}
        <div className="flex min-w-0 flex-col rounded-[24px] border border-[#ECECEC] bg-white xl:col-span-5">
          <div className="border-b border-[#F0F0F0] p-3">
            <div className="flex rounded-full bg-[#F5F5F5] p-1">
              <button
                type="button"
                onClick={() => onChangeRightTab('brain')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[11px] font-semibold transition ${
                  rightTab === 'brain'
                    ? 'bg-[#5D18D1] text-white'
                    : 'text-[#545454] hover:text-black'
                }`}
              >
                <Brain className="h-3.5 w-3.5" />
                Segundo Cerebro
              </button>
              <button
                type="button"
                onClick={() => onChangeRightTab('alerts')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[11px] font-semibold transition ${
                  rightTab === 'alerts'
                    ? 'bg-black text-white'
                    : 'text-[#545454] hover:text-black'
                }`}
              >
                <AlertOctagon className="h-3.5 w-3.5" />
                Alertas ({kpis.activeAmlAlerts})
              </button>
              <button
                type="button"
                onClick={() => onChangeRightTab('webhook')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[11px] font-semibold transition ${
                  rightTab === 'webhook'
                    ? 'bg-black text-white'
                    : 'text-[#545454] hover:text-black'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Integración API
              </button>
            </div>
          </div>

          {rightTab === 'brain' && (
            <div className="flex flex-1 flex-col p-4">
              {/* Compact 2-Row Quick Chips */}
              <div className="mb-3">
                <span className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
                  <Sparkles className="h-3.5 w-3.5 text-[#5D18D1]" />
                  Accesos rápidos
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_BRAIN_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => runBrainQuery(chip.query)}
                      className="rounded-full border border-[#E5E5E5] bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#343535] transition hover:border-[#5D18D1] hover:bg-[#5D18D1]/5 hover:text-[#5D18D1]"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Structured Intelligence Thread */}
              <div
                className="flex-1 space-y-3 overflow-y-auto pr-1"
                style={{ maxHeight: 500 }}
              >
                {chatHistory.map((entry) => {
                  const res = entry.response;
                  const featuredTxs = (res.featuredTxIds ?? [])
                    .map((id) => txMap.get(id))
                    .filter((t): t is Transaction => Boolean(t));

                  return (
                    <div key={entry.id} className="space-y-2">
                      <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-[#5D18D1] px-3.5 py-2 text-xs font-semibold text-white">
                        {entry.query}
                      </div>

                      <div className="space-y-3 rounded-[20px] border border-[#ECECEC] bg-[#FAFAFA] p-4 text-xs">
                        {/* Header & concise summary */}
                        <div>
                          <h4 className="text-sm font-bold tracking-[-0.02em] text-black">
                            {res.answerTitle}
                          </h4>
                          <p className="mt-1 leading-relaxed text-[#545454]">
                            {res.summary}
                          </p>
                        </div>

                        {/* Metric Grid */}
                        {res.metrics && res.metrics.length > 0 && (
                          <div className="grid grid-cols-3 gap-2">
                            {res.metrics.map((m) => (
                              <div
                                key={m.label}
                                className="rounded-xl border border-[#ECECEC] bg-white px-2.5 py-2"
                              >
                                <span className="block text-[10px] font-semibold uppercase tracking-[0.05em] text-[#666666]">
                                  {m.label}
                                </span>
                                <span
                                  className={`mt-0.5 block truncate text-xs font-extrabold tabular-nums ${getMetricToneClass(m.tone)}`}
                                >
                                  {m.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Typology / Tag Pills */}
                        {res.tags && res.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {res.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-[#5D18D1]/20 bg-[#5D18D1]/5 px-2.5 py-0.5 text-[10px] font-semibold text-[#5D18D1]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Onboarding numbered rows (help intent only) */}
                        {res.intent === 'help' && res.bullets.length > 0 && (
                          <div className="space-y-1.5">
                            {res.bullets.map((bullet, i) => (
                              <div
                                key={i}
                                className="flex items-start gap-2 rounded-xl border border-[#ECECEC] bg-white px-3 py-2 text-[#343535]"
                              >
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#5D18D1] text-[10px] font-bold text-white">
                                  {i + 1}
                                </span>
                                <span>{bullet}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Interactive Transaction Mini-Cards */}
                        {featuredTxs.length > 0 && (
                          <div className="space-y-1.5">
                            {featuredTxs.map((ftx) => {
                              const s = accountMap.get(ftx.senderId)?.handle ?? ftx.senderId;
                              const r = accountMap.get(ftx.recipientId)?.handle ?? ftx.recipientId;
                              const isCrit = ftx.evaluation.score >= 70;
                              const isWarn = ftx.evaluation.score >= 35 && !isCrit;
                              return (
                                <button
                                  key={ftx.id}
                                  type="button"
                                  onClick={() => {
                                    onSelectTx(ftx.id);
                                    onSelectAccount(null);
                                  }}
                                  className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left transition hover:border-[#5D18D1] ${
                                    selectedTxId === ftx.id
                                      ? 'border-[#5D18D1] ring-1 ring-[#5D18D1]/20'
                                      : 'border-[#ECECEC]'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-[10px] font-bold text-[#666666]">
                                        {ftx.id}
                                      </span>
                                      <span className="truncate font-bold text-black">
                                        {s} → {r}
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-[#666666]">
                                      {ftx.fromCountry}→{ftx.toCountry} · ${ftx.amountUsdc} USDC
                                    </span>
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                                      isCrit
                                        ? 'bg-[#FFE4E8] text-[#BE123C]'
                                        : isWarn
                                          ? 'bg-[#FEF3C7] text-[#B45309]'
                                          : 'bg-[#EBFBF5] text-[#065F46]'
                                    }`}
                                  >
                                    {ftx.evaluation.score}/100
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Clickable $belotag pills */}
                        {res.highlightedAccountIds.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from(new Set(res.highlightedAccountIds))
                              .slice(0, 5)
                              .map((accId) => {
                                const acc = accountMap.get(accId);
                                if (!acc) return null;
                                return (
                                  <button
                                    key={accId}
                                    type="button"
                                    onClick={() => {
                                      onSelectAccount(accId);
                                      onSelectTx(null);
                                    }}
                                    className="rounded-full border border-[#5D18D1]/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5D18D1] transition hover:bg-[#5D18D1] hover:text-white"
                                  >
                                    {acc.handle}
                                  </button>
                                );
                              })}
                          </div>
                        )}

                        {/* Action bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAEAEA] pt-2.5">
                          <span className="text-[11px] font-semibold text-[#065F46]">
                            {res.suggestedAction}
                          </span>
                          {res.rosCandidateTxId && (
                            <button
                              type="button"
                              onClick={() => onOpenRosModal(res.rosCandidateTxId!)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-black px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:opacity-85"
                            >
                              <FileText className="h-3 w-3 text-[#00E599]" />
                              Abrir borrador ROS/SAR
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runBrainQuery(chatInput);
                }}
                className="mt-3 flex gap-2 border-t border-[#F0F0F0] pt-3"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Pregunta por $belotag, país (CO, PE) o tipología..."
                  className="min-w-0 flex-1 rounded-full border border-[#E5E5E5] bg-[#FAFAFA] px-4 py-2 text-xs font-medium text-black outline-none transition focus:border-[#5D18D1] focus:bg-white"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-black px-4 py-2 text-xs font-semibold text-white transition hover:opacity-85"
                >
                  <Send className="h-3.5 w-3.5" />
                  Consultar
                </button>
              </form>
            </div>
          )}

          {rightTab === 'alerts' && (
            <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: 610 }}>
              {alertQueue.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#666666]">
                  No hay alertas registradas en la red actual.
                </p>
              ) : (
                alertQueue.map((tx) => {
                  const sender = accountMap.get(tx.senderId);
                  const recipient = accountMap.get(tx.recipientId);
                  const isCritical = tx.evaluation.score >= 70;
                  const isCancelled =
                    tx.verificationStatus === 'cancelled_by_user';

                  return (
                    <div
                      key={tx.id}
                      className={`rounded-[18px] border p-4 text-xs transition ${
                        selectedTxId === tx.id
                          ? 'border-[#5D18D1] bg-white'
                          : 'border-[#ECECEC] bg-[#FAFAFA] hover:border-[#D4D4D4]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTx(tx.id);
                            onSelectAccount(null);
                          }}
                          className="text-left"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-[#666666]">
                              {tx.id}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                isCancelled
                                  ? 'bg-[#EBFBF5] text-[#065F46]'
                                  : isCritical
                                    ? 'bg-[#FFE4E8] text-[#BE123C]'
                                    : 'bg-[#FEF3C7] text-[#B45309]'
                              }`}
                            >
                              {isCancelled
                                ? 'Bloqueada por usuario'
                                : `Score ${tx.evaluation.score}/100`}
                            </span>
                          </div>
                          <p className="mt-1.5 font-bold text-black">
                            {sender?.handle} ({tx.fromCountry}) →{' '}
                            {recipient?.handle} ({tx.toCountry}) · $
                            {tx.amountUsdc} USDC
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenRosModal(tx.id)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black px-3 py-1 text-[11px] font-semibold text-white transition hover:opacity-85"
                        >
                          <FileText className="h-3 w-3 text-[#00E599]" />
                          ROS/SAR
                        </button>
                      </div>

                      <p className="mt-1.5 text-[#545454]">
                        {tx.evaluation.analystSummary}
                      </p>

                      {tx.verificationDocLabel && (
                        <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#5D18D1]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#5D18D1]">
                          <CheckCircle className="h-3 w-3" />
                          Respaldo usuario: {tx.verificationDocLabel}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAEAEA] pt-2.5">
                        <span className="text-[11px] text-[#666666]">
                          Estado:{' '}
                          <strong className="text-black">
                            {isCancelled
                              ? 'Protegida (cancelada)'
                              : tx.analystStatus === 'open'
                                ? 'En revisión'
                                : tx.analystStatus === 'approved_released'
                                  ? tx.settled
                                    ? 'Liberada y liquidada'
                                    : 'Liberación simulada'
                                  : tx.analystStatus === 'escalated_ros'
                                    ? 'Escalada a ROS'
                                    : tx.settled
                                      ? 'Falso positivo · liquidada'
                                      : 'Falso positivo'}
                          </strong>
                        </span>
                        {!isCancelled && (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAnalystStatus(tx.id, 'approved_released')
                              }
                              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                                tx.analystStatus === 'approved_released'
                                  ? 'bg-[#065F46] text-white'
                                  : 'bg-[#EBFBF5] text-[#065F46] hover:bg-[#D1FAE5]'
                              }`}
                            >
                              Liberar
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(tx.settled)}
                              onClick={() =>
                                onUpdateAnalystStatus(tx.id, 'escalated_ros')
                              }
                              title={
                                tx.settled
                                  ? 'Operación ya liquidada'
                                  : 'Escalar a ROS'
                              }
                              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                                tx.analystStatus === 'escalated_ros'
                                  ? 'bg-[#BE123C] text-white'
                                  : 'bg-[#FFE4E8] text-[#BE123C] hover:bg-[#FECDD3]'
                              }`}
                            >
                              {tx.settled ? 'Ya liquidada' : 'Escalar ROS'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAnalystStatus(
                                  tx.id,
                                  'marked_false_positive',
                                )
                              }
                              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                                tx.analystStatus === 'marked_false_positive'
                                  ? 'border-black bg-black text-white'
                                  : 'border-[#E5E5E5] bg-white text-[#545454] hover:bg-[#F5F5F5]'
                              }`}
                            >
                              Falso positivo
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {rightTab === 'webhook' && webhookPayload && (
            <div className="flex flex-1 flex-col space-y-3.5 p-4 text-xs">
              <div className="grid grid-cols-3 gap-2 rounded-[16px] border border-[#EFEFEF] bg-[#FAFAFA] p-3 text-center text-[11px]">
                <div>
                  <span className="block font-bold text-black">1. Envío $belotag</span>
                  <span className="text-[#666666]">App Belo</span>
                </div>
                <div className="border-x border-[#E5E5E5] px-1">
                  <span className="block font-bold text-[#5D18D1]">
                    2. Webhook (&lt;180ms)
                  </span>
                  <span className="text-[#666666]">beloShield Engine</span>
                </div>
                <div>
                  <span className="block font-bold text-[#065F46]">3. UX Nativa</span>
                  <span className="text-[#666666]">Control Humano</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded-full bg-[#5D18D1] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                    {webhookPayload.method}
                  </span>
                  <span className="ml-2 font-mono text-[11px] font-semibold text-black">
                    /v1/pre-tx/evaluate
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(curlCommand, 'cURL')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E5] bg-white px-3 py-1 text-[11px] font-semibold text-[#343535] hover:border-[#5D18D1]"
                  >
                    <Terminal className="h-3 w-3 text-[#5D18D1]" />
                    Copiar cURL
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void copyToClipboard(
                        JSON.stringify(webhookPayload, null, 2),
                        'JSON',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E5] bg-white px-3 py-1 text-[11px] font-semibold text-[#343535] hover:border-[#5D18D1]"
                  >
                    <Copy className="h-3 w-3" />
                    Copiar JSON
                  </button>
                </div>
              </div>

              {copyFeedback && (
                <p role="status" className="text-[11px] font-semibold text-[#065F46]">
                  {copyFeedback}
                </p>
              )}

              <div className="space-y-2.5 overflow-y-auto" style={{ maxHeight: 440 }}>
                <div className="rounded-[16px] border border-[#EFEFEF] bg-[#FAFAFA] p-3">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.06em] text-[#666666]">
                    Request · Pre-Transacción ({webhookTargetTx?.id})
                  </span>
                  <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#1E1E24]">
                    {JSON.stringify(webhookPayload.request, null, 2)}
                  </pre>
                </div>

                <div className="belo-gradient-dark rounded-[16px] p-3.5 text-white">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.06em] text-[#00E599]">
                    Response · Decisión beloShield
                  </span>
                  <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#E2E8F0]">
                    {JSON.stringify(webhookPayload.response, null, 2)}
                  </pre>
                </div>

                <div className="rounded-[16px] border border-[#EFEFEF] bg-[#FAFAFA] p-3">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.06em] text-[#666666]">
                    Ejemplo cURL · Contrato Middleware
                  </span>
                  <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#1E1E24]">
                    {curlCommand}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
