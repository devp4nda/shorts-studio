import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'error';
}

interface ToastCardProps {
  toast: ToastItem;
  index: number;
  onDismiss: (id: string) => void;
}

const ToastCard: React.FC<ToastCardProps> = ({ toast, index, onDismiss }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof el.showPopover === 'function') {
      try {
        el.showPopover();
      } catch {
        el.classList.add(':popover-open');
      }
    } else {
      el.classList.add(':popover-open');
    }

    const timer = window.setTimeout(() => {
      if (el.contains(document.activeElement)) return;
      onDismiss(toast.id);
    }, 5500);

    return () => {
      window.clearTimeout(timer);
      if (typeof el.hidePopover === 'function') {
        try {
          el.hidePopover();
        } catch {
          // Already hidden
        }
      }
    };
  }, [toast.id, onDismiss]);

  const accent =
    toast.tone === 'error'
      ? '#ef4444'
      : toast.tone === 'success'
      ? 'var(--studio-primary)'
      : 'var(--studio-cyan)';

  return (
    <div
      ref={ref}
      id={`toast-${toast.id}`}
      {...({ popover: 'manual' } as Record<string, string>)}
      className="toast-item"
      style={{
        ['--toast-index' as string]: index,
        borderLeft: `4px solid ${accent}`,
      }}
    >
      <span style={{ fontSize: 13 }}>{toast.message}</span>
      <button
        type="button"
        className="btn btn-sm"
        aria-label="Close notification"
        {...({ popovertarget: `toast-${toast.id}`, popovertargetaction: 'hide' } as Record<string, string>)}
        onClick={() => onDismiss(toast.id)}
      >
        <X size={13} />
      </button>
    </div>
  );
};

interface ToastRegionProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastRegion: React.FC<ToastRegionProps> = ({ toasts, onDismiss }) => {
  const latest = toasts[toasts.length - 1];

  useEffect(() => {
    if (!latest) return;
    const doc = document as Document & { ariaNotify?: (msg: string) => void };
    if (typeof doc.ariaNotify === 'function') {
      doc.ariaNotify(latest.message);
    }
  }, [latest]);

  return (
    <>
      <p className="sr-only">Notifications</p>
      <div aria-live="polite" className="sr-only">
        {latest ? latest.message : ''}
      </div>
      <div role="region" aria-label="Notifications">
        {toasts.map((toast, idx) => (
          <ToastCard key={toast.id} toast={toast} index={idx} onDismiss={onDismiss} />
        ))}
      </div>
    </>
  );
};
