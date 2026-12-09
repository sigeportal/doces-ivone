import { useState, useEffect } from 'react';
import { Plus, Trash2, Banknote, CreditCard, Smartphone, Percent } from 'lucide-react';
import { PAYMENT_METHODS, formatCurrency } from '@/services/adminOrders';
import CurrencyInput from './CurrencyInput';

const METHOD_ICON = {
  0: Banknote,
  1: CreditCard,
  2: Smartphone,
  3: CreditCard,
};

export default function PdvPaymentSection({
  subtotal = 0,
  deliveryFee = 0,
  requiresPaymentNow = true, // false apenas para delivery "Pagar na entrega"
  hideDiscount = false,
  externalDiscount = null,
  onChange,
}) {
  const [discountType, setDiscountType] = useState('R$'); // 'R$' | '%'
  const [discountCash, setDiscountCash] = useState(0);
  const [discountPercentInput, setDiscountPercentInput] = useState('');
  const [payments, setPayments] = useState([{ tipo_pgm: 0, valor: 0, valorRecebido: 0 }]);

  const numericPercent = Math.max(0, Math.min(100, parseFloat(String(discountPercentInput).replace(',', '.')) || 0));
  const internalDiscount =
    discountType === '%'
      ? Math.min(subtotal, Number(((subtotal * numericPercent) / 100).toFixed(2)))
      : Math.min(subtotal, Number((Number(discountCash) || 0).toFixed(2)));

  const discountValue =
    hideDiscount && externalDiscount !== null
      ? Math.min(subtotal, Math.max(0, Number(externalDiscount) || 0))
      : internalDiscount;

  const totalLiquido = Math.max(0, Number((subtotal + deliveryFee - discountValue).toFixed(2)));

  // Sincroniza valor único automaticamente quando há apenas 1 linha de pagamento
  useEffect(() => {
    if (payments.length === 1) {
      const targetVal = Number(totalLiquido.toFixed(2));
      if (Number(payments[0].valor) !== targetVal) {
        setPayments([{ ...payments[0], valor: targetVal }]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalLiquido, payments.length]);

  const parsedPayments = payments.map((p) => {
    const val = Math.max(0, Number(p.valor) || 0);
    const rec = Math.max(0, Number(p.valorRecebido) || 0);
    const troco =
      Number(p.tipo_pgm) === 0 && rec > val && val > 0 ? Number((rec - val).toFixed(2)) : 0;
    return {
      tipo_pgm: Number(p.tipo_pgm),
      valor: Number(val.toFixed(2)),
      valorRecebido: Number(rec.toFixed(2)),
      troco,
    };
  });

  const totalInformado = parsedPayments.reduce((acc, p) => acc + p.valor, 0);
  const restante = Math.max(0, Number((totalLiquido - totalInformado).toFixed(2)));
  const totalTroco = parsedPayments.reduce((acc, p) => acc + p.troco, 0);
  const isValid = requiresPaymentNow
    ? totalLiquido === 0 || totalInformado >= totalLiquido - 0.01
    : true;

  useEffect(() => {
    onChange?.({
      desconto: discountValue,
      totalLiquido,
      pagamentos: parsedPayments,
      totalInformado,
      restante,
      totalTroco,
      isValid,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discountValue, totalLiquido, totalInformado, totalTroco, isValid, JSON.stringify(parsedPayments)]);

  const handleSelectSingleMethod = (methodId) => {
    setPayments([
      {
        tipo_pgm: methodId,
        valor: Number(totalLiquido.toFixed(2)),
        valorRecebido: 0,
      },
    ]);
  };

  const handleAddSplit = () => {
    const firstMethod = Number(payments[0]?.tipo_pgm ?? 0);
    const nextMethod = PAYMENT_METHODS.find((m) => m.id !== firstMethod)?.id ?? 2;
    setPayments((prev) => [
      ...prev,
      {
        tipo_pgm: nextMethod,
        valor: restante > 0 ? Number(restante.toFixed(2)) : 0,
        valorRecebido: 0,
      },
    ]);
  };

  const handleUpdateLine = (idx, field, val) => {
    setPayments((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: val } : p)));
  };

  const handleRemoveLine = (idx) => {
    setPayments((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 1) {
        return [{ ...next[0], valor: Number(totalLiquido.toFixed(2)) }];
      }
      return next;
    });
  };

  const isMultiPayment = payments.length > 1;

  return (
    <div className="space-y-3">
      {/* Desconto (ocultável quando já definido na etapa anterior) */}
      {!hideDiscount && (
        <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
              <Percent className="w-3.5 h-3.5 text-primary" />
              Desconto (opcional)
            </span>
            <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setDiscountType('R$')}
                className={`px-2 py-0.5 rounded ${
                  discountType === 'R$' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                }`}
              >
                R$
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('%')}
                className={`px-2 py-0.5 rounded ${
                  discountType === '%' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                }`}
              >
                %
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {discountType === 'R$' ? (
              <CurrencyInput
                aria-label="Desconto em reais"
                value={discountCash}
                max={subtotal}
                onChange={setDiscountCash}
              />
            ) : (
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                placeholder="Ex: 10 (%)"
                value={discountPercentInput}
                onChange={(e) => setDiscountPercentInput(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            )}
            {discountValue > 0 && (
              <span className="text-xs font-bold text-rose-500 whitespace-nowrap tabular-nums">
                -{formatCurrency(discountValue)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Resumo de Valores */}
      <div className="p-3 rounded-xl border border-border bg-card space-y-1 text-xs">
        <div className="flex justify-between text-muted-foreground">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatCurrency(subtotal)}</span>
        </div>
        {discountValue > 0 && (
          <div className="flex justify-between text-rose-500 font-semibold">
            <span>Desconto</span>
            <span className="tabular-nums">-{formatCurrency(discountValue)}</span>
          </div>
        )}
        {deliveryFee > 0 && (
          <div className="flex justify-between text-muted-foreground">
            <span>Taxa de Entrega</span>
            <span className="tabular-nums">+{formatCurrency(deliveryFee)}</span>
          </div>
        )}
        <div className="flex justify-between items-center pt-1.5 border-t border-border text-sm font-black">
          <span>Total a Pagar</span>
          <span className="text-base text-primary tabular-nums">{formatCurrency(totalLiquido)}</span>
        </div>
      </div>

      {/* Formas de Pagamento à Vista */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase text-muted-foreground">
            {requiresPaymentNow ? 'Pagamento à Vista' : 'Pagamento Previsto na Entrega'}
          </span>
          {requiresPaymentNow && (
            <button
              type="button"
              onClick={handleAddSplit}
              className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Dividir pagamento
            </button>
          )}
        </div>

        {/* Seleção rápida quando 1 pagamento */}
        {!isMultiPayment && (
          <div className="grid grid-cols-2 gap-1.5">
            {PAYMENT_METHODS.map((m) => {
              const Icon = METHOD_ICON[m.id] || CreditCard;
              const selected = Number(payments[0].tipo_pgm) === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectSingleMethod(m.id)}
                  className={`h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                    selected
                      ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                      : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{m.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Lista de parcelas: somente renderiza cards quando dividido OU quando Dinheiro (campo de troco) */}
        <div className="space-y-2">
          {payments.map((p, idx) => {
            const isCash = Number(p.tipo_pgm) === 0;
            if (!isMultiPayment && !isCash) return null;

            return (
              <div key={idx} className="p-2.5 rounded-xl border border-border bg-muted/15 space-y-2">
                {isMultiPayment && (
                  <div className="flex items-center gap-2">
                    <select
                      value={p.tipo_pgm}
                      onChange={(e) => handleUpdateLine(idx, 'tipo_pgm', Number(e.target.value))}
                      className="flex-1 h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-semibold"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <div className="w-32 shrink-0">
                      <CurrencyInput
                        aria-label={`Valor pagamento ${idx + 1}`}
                        value={p.valor}
                        onChange={(val) => handleUpdateLine(idx, 'valor', val)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(idx)}
                      aria-label="Remover parcela"
                      className="h-9 w-9 rounded-lg border border-border text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Campo de Troco somente quando Dinheiro */}
                {isCash && (
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-[11px] text-muted-foreground font-medium whitespace-nowrap">
                      {requiresPaymentNow ? 'Valor recebido:' : 'Troco para (nota):'}
                    </label>
                    <div className="w-36 shrink-0">
                      <CurrencyInput
                        aria-label="Valor recebido em dinheiro"
                        value={p.valorRecebido}
                        onChange={(val) => handleUpdateLine(idx, 'valorRecebido', val)}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Status de pagamento dividido / troco */}
        {requiresPaymentNow && isMultiPayment && (
          <div
            className={`px-3 py-2 rounded-xl text-xs font-bold flex justify-between ${
              restante > 0.01
                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
            }`}
          >
            <span>{restante > 0.01 ? 'Falta informar:' : 'Pagamento completo'}</span>
            <span className="tabular-nums">
              {restante > 0.01 ? formatCurrency(restante) : formatCurrency(totalInformado)}
            </span>
          </div>
        )}

        {totalTroco > 0 && (
          <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-bold flex justify-between">
            <span>{requiresPaymentNow ? 'Troco a devolver:' : 'Levar troco de:'}</span>
            <span className="tabular-nums">{formatCurrency(totalTroco)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
