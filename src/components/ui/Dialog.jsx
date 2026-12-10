import { useRef } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

export function ModalDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  initialFocusRef,
  maxWidthClass = 'max-w-[520px]',
}) {
  const triggerRef = useRef(null);
  const wasOpenRef = useRef(false);

  if (open && !wasOpenRef.current) {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      triggerRef.current = document.activeElement;
    }
  }
  wasOpenRef.current = open;

  const handleOpenAutoFocus = (event) => {
    if (initialFocusRef?.current && typeof initialFocusRef.current.focus === 'function') {
      event.preventDefault();
      initialFocusRef.current.focus();
    }
  };

  const handleCloseAutoFocus = (event) => {
    const target = triggerRef.current;
    if (target && document.contains(target) && typeof target.focus === 'function') {
      event.preventDefault();
      target.focus();
      triggerRef.current = null;
    }
  };

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-[100] bg-brand-black/45 animate-gds-fade" />
        <RadixDialog.Content
          onOpenAutoFocus={handleOpenAutoFocus}
          onCloseAutoFocus={handleCloseAutoFocus}
          className={`fixed left-1/2 top-1/2 z-[110] w-[calc(100vw-24px)] ${maxWidthClass} max-h-[calc(100dvh-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[8px] border border-brand-stone bg-brand-white shadow-[0_12px_36px_rgba(13,13,13,0.16)] animate-gds-modal focus:outline-none`}
        >
          <div className="flex items-start justify-between gap-4 border-b border-brand-stone px-5 py-4">
            <div className="min-w-0">
              <RadixDialog.Title className="font-heading text-[20px] font-bold tracking-[-0.02em] text-brand-black">
                {title}
              </RadixDialog.Title>
              {description ? (
                <RadixDialog.Description className="mt-1 text-[13px] text-brand-muted">
                  {description}
                </RadixDialog.Description>
              ) : null}
            </div>
            <RadixDialog.Close
              aria-label="Fechar janela"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-brand-muted hover:bg-surface-subtle hover:text-brand-black cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </RadixDialog.Close>
          </div>
          <div className="px-5 py-4">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
