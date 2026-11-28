import { Shield } from 'lucide-react';

interface BeloBrandMarkProps {
  variant?: 'light' | 'dark';
}

export function BeloBrandMark({ variant = 'light' }: BeloBrandMarkProps) {
  const isDark = variant === 'dark';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex flex-col items-start leading-none">
        <div className="flex items-baseline gap-0.5">
          <span
            className={`text-2xl font-extrabold tracking-[-0.05em] ${
              isDark ? 'text-white' : 'text-[#5300DA]'
            }`}
          >
            belo
          </span>
          <span
            className={`text-[10px] font-bold ${
              isDark ? 'text-white/70' : 'text-[#5300DA]/70'
            }`}
          >
            ®
          </span>
        </div>
        {/* Signature Belo neon-mint smile arc beneath "lo" */}
        <svg
          width="36"
          height="9"
          viewBox="0 0 36 9"
          fill="none"
          className="ml-4 -mt-1"
          aria-hidden="true"
        >
          <path
            d="M3 2.5C9.5 7.5 23.5 7.5 32 2"
            stroke="#00E599"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-tight ${
          isDark
            ? 'bg-white/15 text-[#00E599]'
            : 'bg-[#5D18D1] text-white'
        }`}
      >
        <Shield className="h-3 w-3" />
        Shield
      </span>
    </div>
  );
}
