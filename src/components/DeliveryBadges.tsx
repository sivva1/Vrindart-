import { Video, AlertTriangle, Building2 } from 'lucide-react';

export function IndiaPostLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0">
      <svg
        viewBox="0 0 36 24"
        aria-hidden="true"
        className={compact ? 'w-6 h-4' : 'w-8 h-5'}
      >
        <rect x="0.5" y="0.5" width="35" height="23" rx="2" fill="#B91C1C" stroke="#991B1B" />
        <path d="M5 7h19l-3 3H8z" fill="#FBBF24" />
        <path d="M7 12h15l-3 3H10z" fill="#FBBF24" />
        <path d="M9 17h11l-2.5 2.5H11.5z" fill="#FDE68A" />
        <circle cx="28" cy="12" r="3" fill="#FAF7F2" />
      </svg>
      <span className="text-[11px] font-bold tracking-wide uppercase text-[#991B1B]">
        India Post
      </span>
    </span>
  );
}

export function IndiaPostPickupNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex items-start gap-2 bg-[#FFF8EB] border border-[#C5A059]/45 text-[#47423B] ${
        compact ? 'p-2.5 text-[11px]' : 'p-3 text-xs'
      }`}
    >
      <Building2 className="w-3.5 h-3.5 text-[#991B1B] shrink-0 mt-0.5" />
      <p className="leading-snug">
        <strong className="text-[#1C1A17]">India Post Delivery Note:</strong> If doorstep delivery
        is missed or unavailable in your lane, please collect your parcel from your{' '}
        <strong className="text-[#0D261F]">nearest Post Office</strong> using your tracking number
        & ID.
      </p>
    </div>
  );
}

export function UnboxingVideoNotice({
  variant = 'card',
}: {
  variant?: 'card' | 'compact';
}) {
  return (
    <div
      className={`flex items-start gap-2.5 border border-[#C5A059]/60 bg-[#FAF7F2] text-[#1C1A17] ${
        variant === 'compact' ? 'p-3 text-xs' : 'p-3.5 sm:p-4 text-xs sm:text-sm'
      }`}
    >
      <div className="p-1.5 bg-[#0D261F] text-[#C5A059] shrink-0 mt-0.5">
        {variant === 'compact' ? (
          <Video className="w-3.5 h-3.5" />
        ) : (
          <AlertTriangle className="w-4 h-4" />
        )}
      </div>
      <div className="space-y-0.5 leading-snug">
        <p className="font-semibold text-[#0D261F]">
          Unboxing Video Mandatory for Damage Refunds & Replacements
        </p>
        <p className="text-[11px] sm:text-xs text-[#47423B]">
          Claims for transit damage or missing items are valid <strong>only</strong> with a
          continuous, uncut 360° unboxing video starting from the sealed parcel & shipping label.
        </p>
      </div>
    </div>
  );
}
