import { Check, Info, AlertCircle, X } from 'lucide-react';
import { useCrm } from '../../context/CrmContext.jsx';

export function ToastBanner() {
  const { toast, dismissToast } = useCrm();
  if (!toast) return null;

  const isError = toast.tone === 'error';
  const isSuccess = toast.tone === 'success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[140] flex max-w-[calc(100vw-32px)] items-center gap-2.5 rounded-[6px] border border-brand-dark-border bg-brand-black px-4 py-3 text-[14px] text-brand-ivory shadow-[0_10px_28px_rgba(13,13,13,0.22)] animate-gds-modal"
    >
      {isSuccess ? (
        <Check className="h-4 w-4 shrink-0 text-[#5CC28B]" strokeWidth={2} aria-hidden="true" />
      ) : isError ? (
        <AlertCircle className="h-4 w-4 shrink-0 text-[#F28B82]" strokeWidth={2} aria-hidden="true" />
      ) : (
        <Info className="h-4 w-4 shrink-0 text-brand-muted-dark" strokeWidth={2} aria-hidden="true" />
      )}
      <span className="min-w-0 break-words">{toast.message}</span>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Fechar aviso"
        className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-brand-muted-dark hover:bg-brand-graphite hover:text-brand-ivory cursor-pointer"
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}
