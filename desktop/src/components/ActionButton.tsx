import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Info, Loader2, RotateCcw, X } from 'lucide-react';

export interface ActionReceipt {
  id: string;
  title: string;
  detail?: string;
  status: 'success' | 'error' | 'info';
  timestamp: number;
  actionLabel?: string;
  onAction?: () => void;
  onRetry?: () => void;
}

interface ReceiptContextValue {
  receipts: ActionReceipt[];
  pushReceipt: (receipt: Omit<ActionReceipt, 'id' | 'timestamp'>) => string;
  dismissReceipt: (id: string) => void;
}

const ActionReceiptContext = createContext<ReceiptContextValue>({
  receipts: [],
  pushReceipt: () => '',
  dismissReceipt: () => {},
});

export function ActionReceiptProvider({ children }: { children: React.ReactNode }) {
  const [receipts, setReceipts] = useState<ActionReceipt[]>([]);

  const dismissReceipt = useCallback((id: string) => {
    setReceipts((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const pushReceipt = useCallback((input: Omit<ActionReceipt, 'id' | 'timestamp'>) => {
    const id = `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const next: ActionReceipt = { ...input, id, timestamp: Date.now() };
    setReceipts((prev) => [next, ...prev].slice(0, 4));
    if (input.status !== 'error') {
      window.setTimeout(() => {
        setReceipts((prev) => prev.filter((r) => r.id !== id));
      }, 5000);
    }
    return id;
  }, []);

  return (
    <ActionReceiptContext.Provider value={{ receipts, pushReceipt, dismissReceipt }}>
      {children}
      <ActionReceiptStack />
    </ActionReceiptContext.Provider>
  );
}

export function useActionReceipts() {
  return useContext(ActionReceiptContext);
}

export function ActionReceiptStack() {
  const { receipts, dismissReceipt } = useActionReceipts();
  if (receipts.length === 0) return null;

  return (
    <div className="action-receipt-stack" role="status" aria-live="polite">
      {receipts.map((r) => (
        <div key={r.id} className={`action-receipt action-receipt--${r.status}`}>
          <div className="action-receipt__icon">
            {r.status === 'success' ? (
              <Check size={14} />
            ) : r.status === 'error' ? (
              <AlertCircle size={14} />
            ) : (
              <Info size={14} />
            )}
          </div>
          <div className="action-receipt__body">
            <div className="action-receipt__title">{r.title}</div>
            {r.detail ? <div className="action-receipt__detail mono">{r.detail}</div> : null}
            {(r.onAction || r.onRetry) && (
              <div className="action-receipt__actions">
                {r.onAction && r.actionLabel && (
                  <button
                    type="button"
                    className="action-receipt__btn"
                    onClick={() => {
                      r.onAction?.();
                      dismissReceipt(r.id);
                    }}
                  >
                    {r.actionLabel}
                  </button>
                )}
                {r.onRetry && (
                  <button
                    type="button"
                    className="action-receipt__btn action-receipt__btn--retry"
                    onClick={() => {
                      dismissReceipt(r.id);
                      r.onRetry?.();
                    }}
                  >
                    <RotateCcw size={11} /> Retry
                  </button>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            className="action-receipt__close"
            aria-label="Dismiss receipt"
            onClick={() => dismissReceipt(r.id)}
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

export interface ActionResult {
  ok: boolean;
  receiptTitle?: string;
  receiptDetail?: string;
  error?: string;
  actionLabel?: string;
  onReceiptAction?: () => void;
}

export interface ActionButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onAction: () => Promise<ActionResult | void> | ActionResult | void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
  loadingLabel?: string;
  successLabel?: string;
  silent?: boolean;
}

export function ActionButton({
  onAction,
  variant = 'secondary',
  size = 'md',
  icon,
  loadingLabel,
  successLabel,
  silent = false,
  className = '',
  disabled,
  children,
  ...rest
}: ActionButtonProps) {
  const { pushReceipt } = useActionReceipts();
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const execute = useCallback(async () => {
    if (inFlightRef.current || disabled) return;
    inFlightRef.current = true;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setState('loading');
    try {
      const res = await onAction();
      const ok = res === undefined ? true : Boolean(res.ok);
      if (ok) {
        setState('success');
        if (!silent && res && res.receiptTitle) {
          pushReceipt({
            status: 'success',
            title: res.receiptTitle,
            detail: res.receiptDetail,
            actionLabel: res.actionLabel,
            onAction: res.onReceiptAction,
          });
        }
        timerRef.current = window.setTimeout(() => setState('idle'), 1600);
      } else {
        setState('error');
        if (!silent) {
          pushReceipt({
            status: 'error',
            title: (res && res.receiptTitle) || 'Action failed',
            detail: (res && res.error) || 'Operation could not be completed',
            onRetry: () => {
              void execute();
            },
          });
        }
        timerRef.current = window.setTimeout(() => setState('idle'), 2600);
      }
    } catch (err) {
      setState('error');
      const message = err instanceof Error ? err.message : String(err || 'Unexpected error');
      if (!silent) {
        pushReceipt({
          status: 'error',
          title: 'Action failed',
          detail: message,
          onRetry: () => {
            void execute();
          },
        });
      }
      timerRef.current = window.setTimeout(() => setState('idle'), 2600);
    } finally {
      inFlightRef.current = false;
    }
  }, [disabled, onAction, pushReceipt, silent]);

  const variantClass =
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'danger'
      ? 'btn-danger'
      : variant === 'ghost'
      ? 'btn-ghost'
      : 'btn-secondary';

  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || state === 'loading'}
      data-action-state={state}
      className={`btn action-btn ${variantClass} ${size === 'sm' ? 'btn-sm' : ''} action-btn--${state} ${className}`.trim()}
      onClick={() => {
        void execute();
      }}
    >
      <span className="action-btn__slot" aria-hidden="true">
        {state === 'loading' ? (
          <Loader2 size={13} className="spin-icon" />
        ) : state === 'success' ? (
          <Check size={13} />
        ) : state === 'error' ? (
          <AlertCircle size={13} />
        ) : (
          icon || null
        )}
      </span>
      <span className="action-btn__label">
        {state === 'loading' && loadingLabel
          ? loadingLabel
          : state === 'success' && successLabel
          ? successLabel
          : children}
      </span>
    </button>
  );
}
