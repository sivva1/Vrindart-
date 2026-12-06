import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function ToastViewport() {
  const { toasts, dismissToast } = useStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-3 max-w-sm w-full pointer-events-none px-4 sm:px-0 print:hidden"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'error'
            ? AlertCircle
            : Info;
        const borderClass =
          toast.tone === 'error'
            ? 'border-[#8C2F2F]/30'
            : toast.tone === 'success'
            ? 'border-[#C5A059]/60'
            : 'border-black/10';
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 bg-[#0D261F] text-[#FAF7F2] px-4 py-3.5 shadow-lg border ${borderClass}`}
          >
            <Icon className="w-4 h-4 mt-0.5 shrink-0 text-[#C5A059]" />
            <p className="text-sm leading-snug flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#FAF7F2]/60 hover:text-[#FAF7F2] p-0.5 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
