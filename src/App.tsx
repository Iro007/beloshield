import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Brain, HelpCircle, RotateCcw, Smartphone, X } from 'lucide-react';
import type {
  AccountProfile,
  AnalystStatus,
  Transaction,
} from './types/aml';
import {
  FEE_COMPARISON,
  INITIAL_ACCOUNTS,
  buildInitialTransactions,
  createDynamicAccount,
  createLiveTrafficInput,
  normalizeBelotag,
} from './data/mockNetwork';
import { computeKpis, evaluateTransaction } from './engine/amlEngine';
import { BeloBrandMark } from './components/BeloBrandMark';
import {
  UserTransferView,
  type WalletCommitPayload,
} from './components/UserTransferView';
import { AnalyticsView } from './components/AnalyticsView';
import { ComplianceRadarView } from './components/ComplianceRadarView';
import { RosReportModal } from './components/RosReportModal';

export function App() {
  const [accounts, setAccounts] = useState<AccountProfile[]>(INITIAL_ACCOUNTS);
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    buildInitialTransactions(),
  );
  const [activeSenderId, setActiveSenderId] = useState('acc-valeria');
  const [activeView, setActiveView] = useState<'user' | 'analytics' | 'compliance'>('user');
  const [radarTab, setRadarTab] = useState<'brain' | 'alerts' | 'webhook'>('brain');
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [rosModalTxId, setRosModalTxId] = useState<string | null>(null);
  const [isLiveTrafficOn, setIsLiveTrafficOn] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  const txSeqRef = useRef(4020);
  const trafficTickRef = useRef(0);
  const helpContainerRef = useRef<HTMLDivElement | null>(null);
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;

  const walletTransactions = useMemo(
    () => transactions.filter((tx) => !tx.isLiveSimTx),
    [transactions],
  );

  const kpis = useMemo(
    () => computeKpis(transactions, accounts),
    [transactions, accounts],
  );

  // Close help popover on Escape or outside click
  useEffect(() => {
    if (!isHelpOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsHelpOpen(false);
    };
    const handleClick = (e: MouseEvent) => {
      if (
        helpContainerRef.current &&
        !helpContainerRef.current.contains(e.target as Node)
      ) {
        setIsHelpOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClick);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClick);
    };
  }, [isHelpOpen]);

  // Live LATAM cross-border traffic simulator in Radar & Estadísticas (preserves seed bridges)
  useEffect(() => {
    if (!isLiveTrafficOn || activeView === 'user') return;

    const pushLiveTick = () => {
      const currAccounts = accountsRef.current;
      const input = createLiveTrafficInput(trafficTickRef.current);
      trafficTickRef.current += 1;
      const id = `TX-${++txSeqRef.current}`;
      const timestamp = new Date().toISOString();

      setTransactions((prev) => {
        const sender = currAccounts.find((a) => a.id === input.senderId);
        const recipient = currAccounts.find((a) => a.id === input.recipientId);
        if (!sender || !recipient) return prev;

        const evaluation = evaluateTransaction(input, currAccounts, prev);
        const isAutoApproved =
          evaluation.decision === 'APPROVE_ZERO_FRICTION';

        const liveTx: Transaction = {
          id,
          timestamp,
          senderId: input.senderId,
          recipientId: input.recipientId,
          amountUsdc: input.amountUsdc,
          fromCountry: sender.country,
          toCountry: recipient.country,
          concept: input.concept,
          evaluation,
          verificationStatus:
            evaluation.decision === 'PROGRESSIVE_VERIFY_AML'
              ? 'pending'
              : 'none',
          analystStatus: isAutoApproved ? 'approved_released' : 'open',
          settled: false,
          isLiveSimTx: true,
          isNewDemoTx: true,
        };

        const liveTxs = prev.filter((tx) => tx.isLiveSimTx);
        const evicted = liveTxs.length >= 14 ? liveTxs[0].id : null;
        return [...prev.filter((tx) => tx.id !== evicted), liveTx];
      });
    };

    const immediateTimer = setTimeout(pushLiveTick, 350);
    const interval = setInterval(pushLiveTick, 2800);
    return () => {
      clearTimeout(immediateTimer);
      clearInterval(interval);
    };
  }, [isLiveTrafficOn, activeView]);

  const settleBalance = (
    accList: AccountProfile[],
    senderId: string,
    recipientId: string,
    amountUsdc: number,
  ): AccountProfile[] => {
    const netUsdc = +(
      amountUsdc *
      (1 - FEE_COMPARISON.beloShieldFeePct)
    ).toFixed(2);
    return accList.map((acc) => {
      if (acc.id === senderId) {
        return {
          ...acc,
          balanceUsdc: Math.max(0, +(acc.balanceUsdc - amountUsdc).toFixed(2)),
        };
      }
      if (acc.id === recipientId) {
        return {
          ...acc,
          balanceUsdc: +(acc.balanceUsdc + netUsdc).toFixed(2),
        };
      }
      return acc;
    });
  };

  const handleCommitWalletTx = (payload: WalletCommitPayload): Transaction => {
    const sender = accounts.find((a) => a.id === payload.senderId)!;
    const cleanTag = normalizeBelotag(payload.recipientHandle);
    let recipient = accounts.find(
      (a) => normalizeBelotag(a.handle) === cleanTag,
    );
    let nextAccounts = accounts;

    if (!recipient) {
      recipient = createDynamicAccount(
        cleanTag,
        payload.recipientCountry,
        accounts.length,
      );
      nextAccounts = [...accounts, recipient];
    }

    const evaluation = evaluateTransaction(
      {
        senderId: sender.id,
        recipientId: recipient.id,
        amountUsdc: payload.amountUsdc,
        concept: payload.concept,
      },
      nextAccounts,
      walletTransactions,
    );

    const isCancelled = payload.verificationStatus === 'cancelled_by_user';
    const shouldSettleNow =
      !isCancelled &&
      (payload.verificationStatus === 'none' ||
        payload.verificationStatus === 'confirmed_with_warning') &&
      sender.balanceUsdc >= payload.amountUsdc;

    txSeqRef.current += 1;
    const newTx: Transaction = {
      id: `TX-${txSeqRef.current}`,
      timestamp: new Date().toISOString(),
      senderId: sender.id,
      recipientId: recipient.id,
      amountUsdc: payload.amountUsdc,
      fromCountry: sender.country,
      toCountry: recipient.country,
      concept: payload.concept,
      evaluation,
      verificationStatus: payload.verificationStatus,
      verificationDocLabel: payload.verificationDocLabel,
      analystStatus:
        payload.verificationStatus === 'none' || isCancelled
          ? 'approved_released'
          : 'open',
      settled: shouldSettleNow,
      isNewDemoTx: true,
    };

    if (shouldSettleNow) {
      nextAccounts = settleBalance(
        nextAccounts,
        sender.id,
        recipient.id,
        payload.amountUsdc,
      );
    }

    setAccounts(nextAccounts);
    setTransactions((prev) => [...prev, newTx]);
    setSelectedTxId(newTx.id);
    setSelectedAccountId(null);
    return newTx;
  };

  const handleUpdateAnalystStatus = (txId: string, status: AnalystStatus) => {
    const targetTx = transactions.find((tx) => tx.id === txId);
    if (!targetTx) return;

    let didSettle = Boolean(targetTx.settled);
    if (
      (status === 'approved_released' || status === 'marked_false_positive') &&
      !targetTx.settled &&
      !targetTx.isLiveSimTx &&
      targetTx.verificationStatus !== 'cancelled_by_user'
    ) {
      const sender = accounts.find((a) => a.id === targetTx.senderId);
      if (!sender || sender.balanceUsdc < targetTx.amountUsdc) return;
      setAccounts((prev) =>
        settleBalance(prev, targetTx.senderId, targetTx.recipientId, targetTx.amountUsdc),
      );
      didSettle = true;
    }

    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === txId
          ? { ...tx, analystStatus: status, settled: didSettle }
          : tx,
      ),
    );
  };

  const handleInspectInRadar = (
    txId: string,
    tab: 'brain' | 'alerts' | 'webhook' = 'brain',
  ) => {
    setSelectedTxId(txId);
    setSelectedAccountId(null);
    setRadarTab(tab);
    setActiveView('compliance');
  };

  const handleResetDemo = () => {
    setIsLiveTrafficOn(false);
    setAccounts(INITIAL_ACCOUNTS);
    setTransactions(buildInitialTransactions());
    setActiveSenderId('acc-valeria');
    setRadarTab('brain');
    setIsHelpOpen(false);
    setSelectedTxId(null);
    setSelectedAccountId(null);
    setRosModalTxId(null);
    txSeqRef.current = 4020;
    trafficTickRef.current = 0;
    setResetKey((k) => k + 1);
  };

  const rosModalTx = useMemo(
    () => transactions.find((tx) => tx.id === rosModalTxId) ?? null,
    [transactions, rosModalTxId],
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-black">
      {/* Belo Centered Floating Pill Navbar */}
      <div className="sticky top-3 z-30 px-3 pt-2 sm:px-6 sm:pt-3">
        <header
          ref={helpContainerRef}
          className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 rounded-[24px] border border-[#ECECEC] bg-white/95 px-4 py-2.5 shadow-[0_2px_16px_rgba(0,0,0,0.03)] backdrop-blur-md sm:rounded-full sm:px-5"
        >
          <BeloBrandMark variant="light" />

          <div className="flex max-w-full flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-2xl bg-[#F5F5F5] p-1 sm:flex-nowrap sm:gap-0 sm:rounded-full">
              <button
                type="button"
                onClick={() => {
                  setIsLiveTrafficOn(false);
                  setActiveView('user');
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition sm:px-3.5 ${
                  activeView === 'user'
                    ? 'bg-black text-white'
                    : 'text-[#545454] hover:text-black'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span>Billetera</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('analytics')}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition sm:px-3.5 ${
                  activeView === 'analytics'
                    ? 'bg-[#5D18D1] text-white'
                    : 'text-[#545454] hover:text-black'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                <span>Estadísticas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRadarTab('brain');
                  setActiveView('compliance');
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition sm:px-3.5 ${
                  activeView === 'compliance'
                    ? 'bg-[#5D18D1] text-white'
                    : 'text-[#545454] hover:text-black'
                }`}
              >
                <Brain className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap">Segundo Cerebro</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    activeView === 'compliance'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#FFE4E8] text-[#BE123C]'
                  }`}
                >
                  {kpis.activeAmlAlerts}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsHelpOpen((v) => !v)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5E5] bg-white text-[#545454] transition hover:border-[#5D18D1] hover:text-[#5D18D1]"
              title="Qué puedes probar"
              aria-label="Qué puedes probar"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#343535] transition hover:bg-[#F5F5F5]"
              title="Restaurar red y saldos iniciales"
              aria-label="Reiniciar demo"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reiniciar</span>
            </button>
          </div>

          {/* Discreet Testing Guide Popover */}
          {isHelpOpen && (
            <div className="absolute right-2 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-[20px] border border-[#ECECEC] bg-white p-4 text-xs shadow-xl sm:right-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-black">Qué puedes probar</span>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(false)}
                  className="rounded-full p-1 text-[#767676] hover:bg-[#F5F5F5]"
                  aria-label="Cerrar guía"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <ul className="space-y-2 text-[#545454]">
                <li>
                  <strong className="text-black">1. Envío habitual (0 fricción):</strong>{' '}
                  toca <code className="text-[#5D18D1]">$mama.carmen</code> y envía $180 USDC.
                </li>
                <li>
                  <strong className="text-black">2. Detección de mula:</strong>{' '}
                  escribe <code className="text-[#5D18D1]">$cambio.rapido99</code> con los $180 USDC por defecto. beloShield alerta antes de transferir.
                </li>
                <li>
                  <strong className="text-black">3. Smurfing orgánico:</strong>{' '}
                  envía 3 veces seguidas ~$950 USDC a distintos países (o cambia a{' '}
                  <code className="text-[#5D18D1]">$carlos.import</code>) para disparar verificación en 1 paso.
                </li>
              </ul>
            </div>
          )}
        </header>
      </div>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-7">
        {activeView === 'user' ? (
          <UserTransferView
            accounts={accounts}
            key={resetKey}
            transactions={walletTransactions}
            activeSenderId={activeSenderId}
            onChangeSender={setActiveSenderId}
            onCommitWalletTx={handleCommitWalletTx}
            onInspectInRadar={handleInspectInRadar}
          />
        ) : activeView === 'analytics' ? (
          <AnalyticsView
            key={resetKey}
            accounts={accounts}
            transactions={transactions}
            isLiveTrafficOn={isLiveTrafficOn}
            onToggleLiveTraffic={() => setIsLiveTrafficOn((v) => !v)}
            onInspectTxInRadar={handleInspectInRadar}
            onOpenWallet={() => {
              setIsLiveTrafficOn(false);
              setActiveView('user');
            }}
          />
        ) : (
          <ComplianceRadarView
            accounts={accounts}
            transactions={transactions}
            selectedAccountId={selectedAccountId}
            selectedTxId={selectedTxId}
            key={resetKey}
            rightTab={radarTab}
            onChangeRightTab={setRadarTab}
            isLiveTrafficOn={isLiveTrafficOn}
            onToggleLiveTraffic={() => setIsLiveTrafficOn((v) => !v)}
            onSelectAccount={setSelectedAccountId}
            onSelectTx={setSelectedTxId}
            onUpdateAnalystStatus={handleUpdateAnalystStatus}
            onOpenRosModal={(txId) => setRosModalTxId(txId)}
          />
        )}
      </main>

      {/* Signature Belo Dark Midnight-to-Violet Footer */}
      <footer className="belo-gradient-dark mt-14 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-6 py-12 text-center sm:flex-row sm:text-left">
          <div className="space-y-2">
            <BeloBrandMark variant="dark" />
            <p className="text-sm font-medium text-[#D6D3E8]">
              Seguridad sin fricción para que muevas tu plata por Latinoamérica con tranquilidad.
            </p>
          </div>
          <div className="space-y-1 text-xs text-[#BDBDBE] sm:text-right">
            <p className="font-semibold text-white">
              Hackathon 30X · Reto 2: Plata sin fronteras
            </p>
            <p>
              100% datos sintéticos de simulación · Motor AML local sin API keys externas
            </p>
          </div>
        </div>
      </footer>

      <RosReportModal
        tx={rosModalTx}
        accounts={accounts}
        allTransactions={transactions}
        onClose={() => setRosModalTxId(null)}
      />
    </div>
  );
}

export default App;
