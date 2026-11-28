import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CheckCircle2,
  Code2,
  FileCheck2,
  Lock,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  AccountProfile,
  CountryCode,
  RiskEvaluation,
  Transaction,
  VerificationStatus,
} from '../types/aml';
import {
  COUNTRY_META,
  FEE_COMPARISON,
  createDynamicAccount,
  normalizeBelotag,
} from '../data/mockNetwork';
import { evaluateTransaction } from '../engine/amlEngine';

export interface WalletCommitPayload {
  senderId: string;
  recipientHandle: string;
  recipientCountry: CountryCode;
  amountUsdc: number;
  concept: string;
  verificationStatus: VerificationStatus;
  verificationDocLabel?: string;
}

interface PendingReviewState {
  senderId: string;
  recipientHandle: string;
  recipientCountry: CountryCode;
  amountUsdc: number;
  concept: string;
  evaluation: RiskEvaluation;
}

interface UserTransferViewProps {
  accounts: AccountProfile[];
  transactions: Transaction[];
  activeSenderId: string;
  onChangeSender: (senderId: string) => void;
  onCommitWalletTx: (payload: WalletCommitPayload) => Transaction;
  onInspectInRadar: (txId: string, tab?: 'brain' | 'alerts' | 'webhook') => void;
}

const STANDARD_QUICK_AMOUNTS = [50, 180, 450, 950];
const SIMPLE_QUICK_AMOUNTS = [20, 50, 100, 180];
const WALLET_PROFILES = ['acc-valeria', 'acc-diego', 'acc-carlos', 'acc-mama-carmen'];
const DEST_COUNTRIES: CountryCode[] = ['VE', 'CO', 'PE', 'AR', 'MX', 'PA'];

export function UserTransferView({
  accounts,
  transactions,
  activeSenderId,
  onChangeSender,
  onCommitWalletTx,
  onInspectInRadar,
}: UserTransferViewProps) {
  const [recipientInput, setRecipientInput] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [dynamicCountry, setDynamicCountry] = useState<CountryCode>('VE');
  const [amountStr, setAmountStr] = useState('180');
  const [concept, setConcept] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [pendingReview, setPendingReview] = useState<PendingReviewState | null>(
    null,
  );
  const [latestTxId, setLatestTxId] = useState<string | null>(null);
  const sendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (sendTimerRef.current !== null) clearTimeout(sendTimerRef.current);
  }, []);

  const rightPanelRef = useRef<HTMLDivElement | null>(null);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const activeSender = accountMap.get(activeSenderId) ?? accounts[0];
  const simpleMode = activeSender.verifiedTier === 'unbanked_basic';
  const localMeta = COUNTRY_META[activeSender.country];
  const parsedAmount = Number(amountStr);
  const amountUsdc = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const trimmedInput = recipientInput.trim();
  const normalizedTag = normalizeBelotag(recipientInput);

  const isInvalidTag = trimmedInput.length > 0 && !normalizedTag;
  const isSelfSend =
    Boolean(normalizedTag) &&
    normalizeBelotag(activeSender.handle) === normalizedTag;

  const matchedRecipient = useMemo(() => {
    if (!normalizedTag || isSelfSend) return null;
    return (
      accounts.find(
        (a) =>
          a.id !== activeSender.id &&
          normalizeBelotag(a.handle) === normalizedTag,
      ) ?? null
    );
  }, [accounts, activeSender.id, normalizedTag, isSelfSend]);

  const autocompleteMatches = useMemo(() => {
    const q = recipientInput.trim().replace(/^[$@]+/, '').toLowerCase();
    return accounts
      .filter((a) => a.id !== activeSender.id && a.role !== 'offshore_exit')
      .filter((a) => {
        if (!q) return true;
        return (
          a.handle.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          COUNTRY_META[a.country].countryName.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [accounts, activeSender.id, recipientInput]);

  const frequentContacts = useMemo(
    () =>
      ['acc-mama-carmen', 'acc-valeria', 'acc-diego', 'acc-sofia']
        .map((id) => accountMap.get(id))
        .filter((a): a is AccountProfile => Boolean(a && a.id !== activeSender.id))
        .slice(0, 3),
    [accountMap, activeSender.id],
  );

  const hasValidationError =
    !normalizedTag ||
    isInvalidTag ||
    isSelfSend ||
    amountUsdc <= 0 ||
    amountUsdc > activeSender.balanceUsdc;

  // Silent organic pre-check (paused while reviewing staged confirmation)
  const livePreview = useMemo(() => {
    if (hasValidationError || pendingReview) return null;
    if (matchedRecipient) {
      return evaluateTransaction(
        {
          senderId: activeSender.id,
          recipientId: matchedRecipient.id,
          amountUsdc,
          concept: concept.trim() || 'Envío belo',
        },
        accounts,
        transactions,
      );
    }
    const tempAccount = createDynamicAccount(
      normalizedTag,
      dynamicCountry,
      accounts.length,
    );
    return evaluateTransaction(
      {
        senderId: activeSender.id,
        recipientId: tempAccount.id,
        amountUsdc,
        concept: concept.trim() || 'Envío belo',
      },
      [...accounts, tempAccount],
      transactions,
    );
  }, [
    hasValidationError,
    pendingReview,
    matchedRecipient,
    activeSender.id,
    amountUsdc,
    concept,
    accounts,
    transactions,
    normalizedTag,
    dynamicCountry,
  ]);

  const targetCountry: CountryCode = matchedRecipient
    ? matchedRecipient.country
    : dynamicCountry;
  const destMeta = COUNTRY_META[targetCountry];
  const beloFeeUsdc = +(amountUsdc * FEE_COMPARISON.beloShieldFeePct).toFixed(2);
  const bankFeeUsdc = +(amountUsdc * FEE_COMPARISON.traditionalBankFeePct).toFixed(2);
  const feeSavingsUsdc = Math.max(0, +(bankFeeUsdc - beloFeeUsdc).toFixed(2));
  const netUsdc = Math.max(0, amountUsdc - beloFeeUsdc);
  const localConverted = netUsdc * destMeta.ratePerUsdc;

  const latestTx = useMemo(
    () => transactions.find((tx) => tx.id === latestTxId) ?? null,
    [transactions, latestTxId],
  );

  const sentWithWarning = latestTx?.verificationStatus === 'confirmed_with_warning';

  const walletActivity = useMemo(
    () =>
      transactions
        .filter(
          (tx) =>
            tx.senderId === activeSender.id || tx.recipientId === activeSender.id,
        )
        .slice(-7)
        .reverse(),
    [transactions, activeSender.id],
  );

  const scrollToResultOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        rightPanelRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      }, 60);
    }
  };

  const handleSelectContact = (acc: AccountProfile) => {
    setRecipientInput(acc.handle);
    setDynamicCountry(acc.country);
    setIsSearchOpen(false);
    setPendingReview(null);
    setLatestTxId(null);
  };

  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasValidationError || !normalizedTag) return;

    const noteText = concept.trim() || 'Envío belo';
    const targetEval = livePreview;
    if (!targetEval) return;

    setIsSending(true);
    sendTimerRef.current = setTimeout(() => {
      sendTimerRef.current = null;
      if (targetEval.decision === 'APPROVE_ZERO_FRICTION') {
        const created = onCommitWalletTx({
          senderId: activeSender.id,
          recipientHandle: normalizedTag,
          recipientCountry: targetCountry,
          amountUsdc,
          concept: noteText,
          verificationStatus: 'none',
        });
        setPendingReview(null);
        setLatestTxId(created.id);
        setRecipientInput('');
        setConcept('');
      } else {
        // Stage review WITHOUT mutating history or balance yet
        setLatestTxId(null);
        setPendingReview({
          senderId: activeSender.id,
          recipientHandle: normalizedTag,
          recipientCountry: targetCountry,
          amountUsdc,
          concept: noteText,
          evaluation: targetEval,
        });
      }
      setIsSending(false);
      scrollToResultOnMobile();
    }, 220);
  };

  const resolvePendingReview = (
    verificationStatus: VerificationStatus,
    verificationDocLabel?: string,
  ) => {
    if (!pendingReview) return;
    const created = onCommitWalletTx({
      senderId: pendingReview.senderId,
      recipientHandle: pendingReview.recipientHandle,
      recipientCountry: pendingReview.recipientCountry,
      amountUsdc: pendingReview.amountUsdc,
      concept: pendingReview.concept,
      verificationStatus,
      verificationDocLabel,
    });
    setPendingReview(null);
    setLatestTxId(created.id);
    setRecipientInput('');
    setConcept('');
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Column: Belo Balance + Send Money */}
      <div className="min-w-0 space-y-5 lg:col-span-7">
        {/* Belo Balance Card */}
        <section className="belo-gradient-dark rounded-[24px] p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-sm font-bold text-[#00E599]">
                {activeSender.name.charAt(0)}
              </div>
              <div>
                <p className="text-sm font-bold tracking-[-0.02em] text-white">
                  {activeSender.handle}
                </p>
                <p className="text-xs text-[#D6D3E8]">
                  {activeSender.name} · {COUNTRY_META[activeSender.country].countryName}
                </p>
              </div>
            </div>

            {/* Profile switcher */}
            <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-white/10 p-1 sm:rounded-full">
              {WALLET_PROFILES.map((profileId) => {
                const prof = accountMap.get(profileId);
                if (!prof) return null;
                const isActive = prof.id === activeSender.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    disabled={isSending}
                    onClick={() => {
                      onChangeSender(prof.id);
                      setPendingReview(null);
                      setLatestTxId(null);
                    }}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition sm:px-3 ${
                      isActive
                        ? 'bg-white text-black'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {prof.handle}{prof.verifiedTier === 'unbanked_basic' ? ' · Sin banco' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#BDBDBE]">
                {simpleMode ? 'Modo Simple · Tu primera vez' : 'Saldo disponible'}
              </span>
              <p className="mt-1 text-3xl font-extrabold tracking-[-0.04em] text-white tabular-nums sm:text-4xl">
                {simpleMode ? (
                  <>{localMeta.currencySymbol} {(activeSender.balanceUsdc * localMeta.ratePerUsdc).toLocaleString('en-US', { maximumFractionDigits: 2 })} {localMeta.currencyCode}</>
                ) : (
                  <>${activeSender.balanceUsdc.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{' '}
                <span className="text-base font-semibold text-[#D6D3E8] sm:text-lg">
                  USDC
                </span></>
                )}
              </p>
              {simpleMode && (
                <p className="mt-2 text-xs text-[#D6D3E8]">
                  ≈ ${activeSender.balanceUsdc.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC · Tasa de demo<br />
                  Sin banco ni comisiones ocultas · Protegida ante estafas
                </p>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-[#00E599]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Protegido por beloShield
            </span>
          </div>
        </section>

        {/* Native Send Money Card */}
        <form
          onSubmit={handleSendSubmit}
          noValidate
          className="rounded-[24px] border border-[#ECECEC] bg-white p-5 sm:p-6"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5D18D1]">
                Transferencia sin fronteras
              </span>
              <h2 className="mt-0.5 text-xl font-bold tracking-[-0.03em] text-black">
                Enviar dinero
              </h2>
            </div>
            <span className="text-xs font-medium text-[#666666]">
              0.4% comisión · {FEE_COMPARISON.beloShieldEta}
            </span>
          </div>

          {/* Frequent Contacts */}
          <div className="mb-4">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#666666]">
              Contactos frecuentes
            </span>
            <div className="flex flex-wrap gap-2">
              {frequentContacts.map((contact) => {
                const isChosen =
                  normalizedTag === normalizeBelotag(contact.handle);
                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => handleSelectContact(contact)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      isChosen
                        ? 'border-[#5D18D1] bg-[#5D18D1] text-white'
                        : 'border-[#E5E5E5] bg-[#FAFAFA] text-black hover:border-[#5D18D1]/50'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                        isChosen
                          ? 'bg-white/20 text-white'
                          : 'bg-[#5D18D1]/10 text-[#5D18D1]'
                      }`}
                    >
                      {contact.country}
                    </span>
                    {contact.handle}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Free-text $belotag search */}
          <div className="relative mb-4">
            <label
              htmlFor="belotag-input"
              className="mb-1.5 block text-xs font-semibold text-[#343535]"
            >
              Para ($belotag)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#666666]" />
              <input
                id="belotag-input"
                type="text"
                value={recipientInput}
                onFocus={() => setIsSearchOpen(true)}
                onBlur={() => setTimeout(() => setIsSearchOpen(false), 160)}
                onChange={(e) => {
                  setRecipientInput(e.target.value);
                  setIsSearchOpen(true);
                  setPendingReview(null);
                  setLatestTxId(null);
                }}
                placeholder="Ej. $mama.carmen, $cambio.rapido99 o $juan.perez"
                className="w-full rounded-[14px] border border-[#E5E5E5] bg-[#FAFAFA] py-2.5 pl-10 pr-4 text-sm font-medium text-black outline-none transition focus:border-[#5D18D1] focus:bg-white"
                autoComplete="off"
              />
            </div>

            {isSearchOpen && autocompleteMatches.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1.5 overflow-hidden rounded-[16px] border border-[#E5E5E5] bg-white shadow-lg">
                {autocompleteMatches.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectContact(acc);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs transition hover:bg-[#FAFAFA]"
                  >
                    <div>
                      <p className="font-bold text-black">{acc.handle}</p>
                      <p className="text-[#666666]">{acc.name}</p>
                    </div>
                    <span className="rounded-full bg-[#F5F5F5] px-2.5 py-1 text-[11px] font-medium text-[#545454]">
                      {COUNTRY_META[acc.country].countryName}
                      {acc.verifiedTier === 'unbanked_basic'
                        ? ' · Sin banco'
                        : acc.accountAgeDays <= 7
                          ? ' · Cuenta nueva'
                          : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Dynamic new $belotag country selector */}
            {normalizedTag && !isSelfSend && !matchedRecipient && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#EFEFEF] bg-[#FAFAFA] px-3.5 py-2">
                <span className="text-[11px] font-medium text-[#545454]">
                  Nuevo destinatario <strong className="text-black">{normalizedTag}</strong> · País destino:
                </span>
                <div className="flex flex-wrap gap-1">
                  {DEST_COUNTRIES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setDynamicCountry(code);
                        setPendingReview(null);
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        dynamicCountry === code
                          ? 'bg-[#5D18D1] text-white'
                          : 'border border-[#E5E5E5] bg-white text-[#545454]'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {matchedRecipient?.verifiedTier === 'unbanked_basic' && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#EBFBF5] px-3 py-1 text-[11px] font-semibold text-[#065F46]">
                <UserCheck className="h-3.5 w-3.5 text-[#00A870]" />
                Cuenta simplificada para usuario no bancarizado
              </p>
            )}
          </div>

          {/* Amount + Quick Chips + Local Preview */}
          <div className="mb-4 grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label
                htmlFor="wallet-amount-input"
                className="mb-1.5 block text-xs font-semibold text-[#343535]"
              >
                Monto (USDC)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-3 text-lg font-bold text-[#666666]">
                  $
                </span>
                <input
                  id="wallet-amount-input"
                  type="number"
                  step="any"
                  value={amountStr}
                  onChange={(e) => {
                    setAmountStr(e.target.value);
                    setPendingReview(null);
                    setLatestTxId(null);
                  }}
                  className="w-full rounded-[14px] border border-[#E5E5E5] bg-[#FAFAFA] py-2.5 pl-8 pr-16 text-xl font-extrabold tracking-tight text-black tabular-nums outline-none transition focus:border-[#5D18D1] focus:bg-white"
                />
                <span className="pointer-events-none absolute right-4 top-3.5 text-xs font-bold text-[#666666]">
                  USDC
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(simpleMode ? SIMPLE_QUICK_AMOUNTS : STANDARD_QUICK_AMOUNTS).map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmountStr(String(amt));
                      setPendingReview(null);
                      setLatestTxId(null);
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums transition ${
                      amountUsdc === amt
                        ? 'bg-black text-white'
                        : 'border border-[#E5E5E5] bg-[#FAFAFA] text-[#545454] hover:border-black'
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-center rounded-[16px] border border-[#C6F2E1] bg-[#EBFBF5] px-4 py-3 sm:col-span-5">
              {normalizedTag && !isSelfSend ? (
                <>
                  <span className="text-[11px] font-medium text-[#065F46]">
                    Recibe en {destMeta.countryName}
                  </span>
                  <span className="mt-1 text-lg font-extrabold tracking-tight text-[#065F46] tabular-nums">
                    {destMeta.currencySymbol}{' '}
                    {localConverted.toLocaleString('es-CO', {
                      maximumFractionDigits: 0,
                    })}{' '}
                    {destMeta.currencyCode}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#065F46]/85 tabular-nums">
                    Ahorras ${feeSavingsUsdc.toFixed(2)} vs banco (6.8%)
                  </span>
                </>
              ) : (
                <span className="text-xs font-medium text-[#065F46]">
                  Elige un destinatario para calcular el cambio y ahorro vs banca tradicional.
                </span>
              )}
            </div>
          </div>

          {/* Optional Note */}
          <div className="mb-4">
            <label
              htmlFor="wallet-note-input"
              className="mb-1.5 block text-xs font-semibold text-[#343535]"
            >
              Nota (opcional)
            </label>
            <input
              id="wallet-note-input"
              type="text"
              value={concept}
              onChange={(e) => {
                setConcept(e.target.value);
                setPendingReview(null);
                setLatestTxId(null);
              }}
              placeholder="Ej. Remesa, cena, diseño, factura..."
              className="w-full rounded-[14px] border border-[#E5E5E5] bg-[#FAFAFA] px-3.5 py-2 text-sm text-black outline-none transition focus:border-[#5D18D1] focus:bg-white"
            />
          </div>

          {/* Inline Validation Errors */}
          {isInvalidTag && (
            <p className="mb-3 text-xs font-semibold text-[#BE123C]">
              Ingresa un $belotag válido usando letras, números o puntos (ej. $juan.perez).
            </p>
          )}
          {isSelfSend && (
            <p className="mb-3 text-xs font-semibold text-[#BE123C]">
              No puedes enviarte dinero a tu propio $belotag ({activeSender.handle}).
            </p>
          )}
          {!isInvalidTag && !isSelfSend && normalizedTag && amountUsdc <= 0 && (
            <p className="mb-3 text-xs font-semibold text-[#BE123C]">
              Ingresa un monto mayor a $0 USDC para continuar.
            </p>
          )}
          {!isInvalidTag &&
            !isSelfSend &&
            normalizedTag &&
            amountUsdc > activeSender.balanceUsdc && (
              <p className="mb-3 text-xs font-semibold text-[#BE123C]">
                Saldo insuficiente en {activeSender.handle} (disponible: $
                {activeSender.balanceUsdc.toLocaleString('en-US')} USDC).
              </p>
            )}

          {/* Live Pre-Check Banner (only when valid and not already in staged review) */}
          {livePreview && !pendingReview && (
            <div className="mb-4">
              {livePreview.decision === 'APPROVE_ZERO_FRICTION' ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46]">
                  <CheckCircle2 className="h-4 w-4 text-[#00A870]" />
                  Verificado por beloShield · envío instantáneo sin fricción
                </p>
              ) : livePreview.decision === 'WARN_HUMAN_CHECK' ? (
                <div className="flex items-center gap-2 rounded-[14px] border border-[#FCD996] bg-[#FFF8EB] px-3.5 py-2.5 text-xs font-semibold text-[#92400E]">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
                  <span>
                    {matchedRecipient
                      ? `beloShield detectó señales de riesgo hacia ${normalizedTag}. Revisa antes de confirmar.`
                      : `beloShield detectó señales de alerta hacia la cuenta nueva ${normalizedTag}. Revisa antes de confirmar.`}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-[14px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-semibold text-[#9F1239]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#E11D48]" />
                  <span>
                    Patrón de riesgo detectado · requerirá respaldo rápido en 1 paso sin congelar tu cuenta.
                  </span>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={hasValidationError || isSending || Boolean(pendingReview)}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-black px-6 py-3.5 text-sm font-semibold text-white transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
            {isSending
              ? 'Procesando envío...'
              : pendingReview
                ? 'Confirma o cancela la revisión a la derecha'
                : livePreview?.decision === 'WARN_HUMAN_CHECK'
                  ? 'Revisar alerta y continuar'
                  : livePreview?.decision === 'PROGRESSIVE_VERIFY_AML'
                    ? 'Continuar con verificación en 1 paso'
                    : `Enviar $${amountUsdc.toLocaleString('en-US')} USDC`}
          </button>
        </form>
      </div>

      {/* Right Column: Staged Pre-Send Review / Receipt + Wallet Activity */}
      <div ref={rightPanelRef} className="min-w-0 space-y-5 lg:col-span-5">
        {/* Staged Pre-Confirmation Review (before mutating ledger/balance) */}
        {pendingReview && (
          <section className="rounded-[24px] border-2 border-[#5D18D1]/30 bg-white p-5">
            {pendingReview.evaluation.decision === 'WARN_HUMAN_CHECK' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8EB] px-3 py-1 text-[11px] font-bold text-[#92400E]">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                    Escudo Preventivo · Score {pendingReview.evaluation.score}/100
                  </span>
                  <span className="text-[11px] font-semibold text-[#666666]">
                    Pre-confirmación
                  </span>
                </div>

                <p className="text-sm font-bold text-black">
                  {pendingReview.evaluation.userSummary}
                </p>

                <div className="space-y-2">
                  {pendingReview.evaluation.triggeredRules
                    .filter((r) => r.points > 0)
                    .map((r) => (
                      <div
                        key={r.code}
                        className="rounded-[14px] border border-[#EFEFEF] bg-[#FAFAFA] p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                r.severity === 'critical'
                                  ? 'bg-[#E11D48]'
                                  : r.severity === 'high'
                                    ? 'bg-[#D97706]'
                                    : 'bg-[#5D18D1]'
                              }`}
                            />
                            <span className="font-bold text-black">{r.label}</span>
                          </div>
                          <span className="shrink-0 rounded-full bg-[#FFE4E8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#BE123C] tabular-nums">
                            +{r.points} pts
                          </span>
                        </div>
                        <p className="mt-1 pl-4 text-[#545454]">
                          {r.userExplanation}
                        </p>
                      </div>
                    ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => resolvePendingReview('cancelled_by_user')}
                    className="inline-flex items-center gap-1.5 rounded-full bg-black px-4 py-2 text-xs font-semibold text-white transition hover:opacity-85"
                  >
                    <XCircle className="h-3.5 w-3.5 text-[#00E599]" />
                    Cancelar y proteger mi plata
                  </button>
                  <button
                    type="button"
                    onClick={() => resolvePendingReview('confirmed_with_warning')}
                    className="rounded-full border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#343535] hover:bg-[#F5F5F5]"
                  >
                    Enviar bajo mi riesgo
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-3 py-1 text-[11px] font-bold text-[#BE123C]">
                    <Lock className="h-3.5 w-3.5" />
                    Verificación 1-Paso · Score {pendingReview.evaluation.score}/100
                  </span>
                  <span className="text-[11px] font-semibold text-[#666666]">
                    Pre-liquidación
                  </span>
                </div>

                <p className="text-sm font-bold text-black">
                  {pendingReview.evaluation.userSummary}
                </p>

                <div className="space-y-2">
                  {pendingReview.evaluation.triggeredRules
                    .filter((r) => r.points > 0)
                    .map((r) => (
                      <div
                        key={r.code}
                        className="rounded-[14px] border border-[#EFEFEF] bg-[#FAFAFA] p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                r.severity === 'critical'
                                  ? 'bg-[#E11D48]'
                                  : r.severity === 'high'
                                    ? 'bg-[#D97706]'
                                    : 'bg-[#5D18D1]'
                              }`}
                            />
                            <span className="font-bold text-black">{r.label}</span>
                          </div>
                          <span className="shrink-0 rounded-full bg-[#FFE4E8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#BE123C] tabular-nums">
                            +{r.points} pts
                          </span>
                        </div>
                        <p className="mt-1 pl-4 text-[#545454]">
                          {r.userExplanation}
                        </p>
                      </div>
                    ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      resolvePendingReview(
                        'submitted_invoice',
                        'Factura freelance / exportación',
                      )
                    }
                    className="rounded-full bg-[#5D18D1] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Adjuntar factura
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      resolvePendingReview(
                        'submitted_payroll',
                        'Recibo salarial',
                      )
                    }
                    className="rounded-full border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#343535] hover:bg-[#F5F5F5]"
                  >
                    Recibo salarial
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      resolvePendingReview(
                        'submitted_remittance',
                        'Declaración de remesa',
                      )
                    }
                    className="rounded-full border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#343535] hover:bg-[#F5F5F5]"
                  >
                    Declaración de remesa
                  </button>
                  <button
                    type="button"
                    onClick={() => resolvePendingReview('cancelled_by_user')}
                    className="rounded-full border border-[#FECDD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Committed Transaction Result */}
        {!pendingReview && latestTx && (
          <section className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
            {latestTx.verificationStatus === 'cancelled_by_user' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBFBF5] px-3 py-1 text-[11px] font-bold text-[#065F46]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#00A870]" />
                    Dinero protegido · 0 descontado
                  </span>
                  <span className="font-mono text-xs text-[#666666]">
                    {latestTx.id}
                  </span>
                </div>
                <p className="text-sm font-bold text-black">
                  Cancelaste el envío de ${latestTx.amountUsdc.toLocaleString('en-US')} USDC a{' '}
                  {accountMap.get(latestTx.recipientId)?.handle}.
                </p>
                <button
                  type="button"
                  onClick={() => onInspectInRadar(latestTx.id, 'brain')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#5D18D1] px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  Ver en Segundo Cerebro AML
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : latestTx.verificationStatus.startsWith('submitted_') ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F0FD] px-3 py-1 text-[11px] font-bold text-[#5D18D1]">
                    <FileCheck2 className="h-3.5 w-3.5" />
                    En revisión prioritaria · Pendiente de débito
                  </span>
                  <span className="font-mono text-xs text-[#666666]">
                    {latestTx.id}
                  </span>
                </div>
                <p className="text-sm font-bold text-black">
                  Respaldo recibido ({latestTx.verificationDocLabel})
                </p>
                <p className="text-xs text-[#545454]">
                  Tu cuenta sigue activa sin bloqueos. El débito se realiza cuando un analista aprueba el envío desde el Radar AML.
                </p>
                <button
                  type="button"
                  onClick={() => onInspectInRadar(latestTx.id, 'alerts')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#5D18D1] px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  Liberar o revisar en Radar AML
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${sentWithWarning ? 'bg-amber-100 text-amber-900' : 'bg-[#EBFBF5] text-[#065F46]'}`}>
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {sentWithWarning
                      ? 'Enviado bajo tu confirmación · Registrado en Radar'
                      : `Envío completado · ${latestTx.evaluation.latencyMs} ms`}
                  </span>
                  <span className="font-mono text-xs text-[#666666]">
                    {latestTx.id}
                  </span>
                </div>
                <p className="text-sm font-bold text-black">
                  Enviaste ${latestTx.amountUsdc.toLocaleString('en-US')} USDC a{' '}
                  {accountMap.get(latestTx.recipientId)?.handle}
                </p>
                <p className="text-xs text-[#545454]">
                  {sentWithWarning ? 'Confirmaste el envío después de revisar la alerta preventiva.' : latestTx.evaluation.userSummary}
                </p>
                <button
                  type="button"
                  onClick={() => onInspectInRadar(latestTx.id, 'webhook')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-[#FAFAFA] px-3.5 py-1.5 text-xs font-semibold text-[#5D18D1] transition hover:border-[#5D18D1]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Ver Webhook JSON y Radar
                </button>
              </div>
            )}
          </section>
        )}

        {/* Wallet Activity Feed */}
        <section className="rounded-[24px] border border-[#ECECEC] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-[-0.02em] text-black">
              Actividad de {activeSender.handle}
            </h3>
            <span className="text-[11px] font-medium text-[#666666]">
              Últimos movimientos
            </span>
          </div>

          {walletActivity.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#666666]">
              Aún no hay movimientos registrados para esta cuenta.
            </p>
          ) : (
            <div className="divide-y divide-[#F5F5F5]">
              {walletActivity.map((tx) => {
                const isOutgoing = tx.senderId === activeSender.id;
                const counterparty = accountMap.get(
                  isOutgoing ? tx.recipientId : tx.senderId,
                );
                const isProtected = tx.verificationStatus === 'cancelled_by_user';
                const isHeld =
                  !isProtected &&
                  !tx.settled &&
                  tx.evaluation.decision === 'PROGRESSIVE_VERIFY_AML';

                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          isProtected
                            ? 'bg-[#EBFBF5] text-[#00A870]'
                            : isHeld
                              ? 'bg-[#FFF1F2] text-[#E11D48]'
                              : isOutgoing
                                ? 'bg-[#F5F5F5] text-black'
                                : 'bg-[#EBFBF5] text-[#065F46]'
                        }`}
                      >
                        {isOutgoing ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <ArrowDownLeft className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-black">
                          {isOutgoing ? 'A ' : 'De '}
                          {counterparty?.handle ?? 'Cuenta'}
                        </p>
                        <p className="truncate text-[11px] text-[#666666]">
                          {tx.concept} · {tx.fromCountry}→{tx.toCountry}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`font-bold tabular-nums ${
                          isProtected
                            ? 'text-[#666666] line-through'
                            : isOutgoing
                              ? 'text-black'
                              : 'text-[#065F46]'
                        }`}
                      >
                        {isOutgoing ? '-' : '+'}${tx.amountUsdc} USDC
                      </p>
                      <button
                        type="button"
                        onClick={() => onInspectInRadar(tx.id, 'webhook')}
                        className="text-[10px] font-semibold text-[#5D18D1] hover:underline"
                      >
                        {isProtected
                          ? 'Protegido · Ver API'
                          : isHeld
                            ? 'En revisión · Ver'
                            : 'Ver detalle'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
