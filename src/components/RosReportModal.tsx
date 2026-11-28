import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileWarning,
  Network,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { AccountProfile, Transaction } from '../types/aml';
import { buildRosReportData, generateRosReport } from '../engine/secondBrain';

interface RosReportModalProps {
  tx: Transaction | null;
  accounts: AccountProfile[];
  allTransactions: Transaction[];
  onClose: () => void;
}

export function RosReportModal({
  tx,
  accounts,
  allTransactions,
  onClose,
}: RosReportModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!tx) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [tx, onClose]);

  const reportData = useMemo(() => {
    if (!tx) return null;
    return buildRosReportData(tx, accounts, allTransactions);
  }, [tx, accounts, allTransactions]);

  const plainReportText = useMemo(() => {
    if (!tx) return '';
    return generateRosReport(tx, accounts, allTransactions);
  }, [tx, accounts, allTransactions]);

  if (!tx || !reportData) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainReportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([plainReportText], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${reportData.referenceId}-beloShield.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const isCritical = reportData.score >= 70;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ros-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border border-[#ECECEC] bg-white shadow-2xl">
        {/* Dark Belo Header */}
        <div className="belo-gradient-dark flex items-center justify-between px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-[#00E599]">
              <FileWarning className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="ros-modal-title"
                  className="text-base font-bold tracking-[-0.02em] text-white"
                >
                  Reporte de Operación Sospechosa (ROS / SAR)
                </h2>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#00E599]">
                  {reportData.referenceId}
                </span>
              </div>
              <p className="text-xs text-[#D6D3E8]">
                Documento estructurado UIF / GAFI · Emitido {reportData.generatedAt}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-white/75 transition hover:bg-white/15 hover:text-white"
            aria-label="Cerrar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Visual Document Sheet */}
        <div className="flex-1 overflow-y-auto bg-[#FAFAFA] p-5 sm:p-6">
          <div className="space-y-5 rounded-[20px] border border-[#E5E5E5] bg-white p-5 sm:p-6">
            {/* Executive Header Summary */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F0F0F0] pb-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      isCritical
                        ? 'bg-[#FFE4E8] text-[#BE123C]'
                        : 'bg-[#FFF8EB] text-[#92400E]'
                    }`}
                  >
                    {reportData.decisionLabel}
                  </span>
                  <span className="rounded-full bg-[#F5F5F5] px-3 py-1 text-[11px] font-semibold text-[#343535]">
                    {reportData.corridorLabel}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {reportData.typologies.map((typ) => (
                    <span
                      key={typ}
                      className="rounded-full border border-[#5D18D1]/20 bg-[#5D18D1]/5 px-2.5 py-0.5 text-[11px] font-semibold text-[#5D18D1]"
                    >
                      {typ}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#ECECEC] bg-[#FAFAFA] px-4 py-2.5 text-right">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.07em] text-[#666666]">
                  Score de Riesgo
                </span>
                <span
                  className={`text-2xl font-extrabold tabular-nums ${
                    isCritical ? 'text-[#BE123C]' : 'text-[#D97706]'
                  }`}
                >
                  {reportData.score}/100
                </span>
              </div>
            </div>

            {/* 1. Sujetos Involucrados */}
            <section className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[#666666]">
                <User className="h-3.5 w-3.5 text-[#5D18D1]" />
                1. Sujetos Involucrados y Operación
              </h3>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#666666]">
                    Originante
                  </span>
                  <p className="mt-1 text-sm font-bold text-black">
                    {reportData.sender.name}
                  </p>
                  <p className="font-semibold text-[#5D18D1]">
                    {reportData.sender.handle}
                  </p>
                  <p className="mt-1.5 text-[#545454]">
                    {reportData.sender.countryName} ·{' '}
                    {reportData.sender.accountAgeDays === 1
                      ? '1 día'
                      : `${reportData.sender.accountAgeDays} días`}{' '}
                    de antigüedad
                  </p>
                  <span className="mt-2 inline-block rounded-full border border-[#E5E5E5] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#343535]">
                    {reportData.sender.tierLabel}
                  </span>
                </div>

                <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#666666]">
                    Beneficiario
                  </span>
                  <p className="mt-1 text-sm font-bold text-black">
                    {reportData.recipient.name}
                  </p>
                  <p className="font-semibold text-[#5D18D1]">
                    {reportData.recipient.handle}
                  </p>
                  <p className="mt-1.5 text-[#545454]">
                    {reportData.recipient.countryName} ·{' '}
                    {reportData.recipient.accountAgeDays === 1
                      ? '1 día'
                      : `${reportData.recipient.accountAgeDays} días`}{' '}
                    de antigüedad
                  </p>
                  <span className="mt-2 inline-block rounded-full border border-[#E5E5E5] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#343535]">
                    {reportData.recipient.tierLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] px-4 py-2.5 text-xs">
                <span>
                  <strong className="text-[#545454]">Monto evaluado:</strong>{' '}
                  <strong className="text-sm text-black tabular-nums">
                    USD {reportData.amountUsdc.toLocaleString('en-US')} USDC
                  </strong>
                </span>
                <span className="text-[#545454]">
                  Concepto declarado:{' '}
                  <strong className="text-black">"{reportData.concept}"</strong>
                </span>
              </div>
            </section>

            {/* 2. Señales de Alerta y Evidencia */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[#666666]">
                <AlertTriangle className="h-3.5 w-3.5 text-[#E11D48]" />
                2. Señales de Alerta y Evidencia Explicable
              </h3>
              <div className="space-y-2">
                {reportData.signals.map((sig, idx) => (
                  <div
                    key={`${sig.label}-${idx}`}
                    className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-black">
                        {idx + 1}. {sig.label}
                      </span>
                      <span className="rounded-full bg-[#FFE4E8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#BE123C] tabular-nums">
                        +{sig.points} pts
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-[#545454]">
                      {sig.evidence}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. Análisis de Red */}
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[#666666]">
                <Network className="h-3.5 w-3.5 text-[#5D18D1]" />
                3. Análisis de Red y Volumen Relacionado
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5 text-xs">
                  <span className="text-[#666666]">Operaciones conectadas</span>
                  <p className="mt-0.5 text-lg font-extrabold text-black tabular-nums">
                    {reportData.cluster.relatedTxCount} movimientos
                  </p>
                </div>
                <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5 text-xs">
                  <span className="text-[#666666]">Volumen acumulado en cluster</span>
                  <p className="mt-0.5 text-lg font-extrabold text-black tabular-nums">
                    USD {reportData.cluster.totalVolumeUsdc.toLocaleString('en-US')} USDC
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {reportData.cluster.connectedHandles.map((handle) => (
                  <span
                    key={handle}
                    className="rounded-full border border-[#E5E5E5] bg-[#FAFAFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#343535]"
                  >
                    {handle}
                  </span>
                ))}
              </div>
            </section>

            {/* 4. Control Humano y Cumplimiento */}
            <section className="space-y-2.5 border-t border-[#F0F0F0] pt-4">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[#666666]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#00A870]" />
                4. Trazabilidad de Control Humano y Cumplimiento
              </h3>
              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-[#666666]">
                    Estado del usuario
                  </span>
                  <p className="mt-1 font-semibold text-black">
                    {reportData.verificationLabel}
                  </p>
                  {reportData.verificationDocLabel && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#5D18D1]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#5D18D1]">
                      <CheckCircle2 className="h-3 w-3" />
                      {reportData.verificationDocLabel}
                    </span>
                  )}
                </div>
                <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-3.5">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-[#666666]">
                    Disposición del analista
                  </span>
                  <p className="mt-1 font-semibold text-black">
                    {reportData.analystLabel}
                  </p>
                </div>
              </div>
            </section>

            <p className="text-center text-[11px] text-[#666666]">
              Generado por beloShield · Datos 100% sintéticos de simulación cross-border
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEFEF] bg-white px-6 py-4">
          <span className="text-xs font-medium text-[#545454]">
            Listo para revisión interna de cumplimiento y UIF
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-full bg-[#5D18D1] px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#00E599]" />
                  Copiado al portapapeles
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar texto
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 rounded-full bg-black px-4 py-2 text-xs font-semibold text-white transition hover:opacity-85"
            >
              <Download className="h-4 w-4" />
              Descargar reporte
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
