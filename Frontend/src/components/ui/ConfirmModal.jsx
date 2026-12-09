import { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

const VARIANT_CONFIG = {
  danger: {
    iconBg: 'bg-rose-500/10 text-rose-500 border-rose-500/30',
    buttonBg: 'bg-rose-600 hover:bg-rose-700 text-white',
    Icon: Trash2,
  },
  warning: {
    iconBg: 'bg-amber-500/10 text-amber-500 border-amber-500/30',
    buttonBg: 'bg-amber-600 hover:bg-amber-700 text-white',
    Icon: AlertTriangle,
  },
  primary: {
    iconBg: 'bg-primary/10 text-primary border-primary/30',
    buttonBg: 'bg-primary hover:bg-primary/90 text-primary-foreground',
    Icon: AlertTriangle,
  },
};

export default function ConfirmModal({
  isOpen,
  title,
  description,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  variant = 'danger',
  isLoading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !isLoading) onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const cfg = VARIANT_CONFIG[variant] || VARIANT_CONFIG.danger;
  const Icon = cfg.Icon;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onCancel?.();
      }}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-5 flex items-start gap-3.5">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${cfg.iconBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="font-extrabold text-base text-foreground leading-snug">{title}</h3>
            {description && (
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{description}</p>
            )}
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            aria-label="Fechar confirmação"
            className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-muted inline-flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3.5 border-t border-border bg-muted/20 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className="h-10 px-4 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold transition-colors disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`h-10 px-4 rounded-xl text-xs font-bold shadow-sm transition-all disabled:opacity-50 ${cfg.buttonBg}`}
          >
            {isLoading ? 'Processando...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
