import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Send,
  Bike,
  ShoppingBag,
  MapPin,
  User,
  Phone,
} from 'lucide-react';
import PdvPaymentSection from './PdvPaymentSection';
import CurrencyInput from './CurrencyInput';
import { formatCurrency } from '@/services/adminOrders';
import { maskPhoneBR } from '@/utils/formatters';

export default function DirectCheckoutModal({
  isOpen,
  onClose,
  directMode = 'BALCAO', // 'BALCAO' | 'DELIVERY'
  cart = [],
  subtotal = 0,
  discountValue = 0,
  clientName,
  setClientName,
  clientPhone,
  setClientPhone,
  deliveryAddress,
  setDeliveryAddress,
  deliveryFee,
  setDeliveryFee,
  orderObs,
  setOrderObs,
  isSubmitting = false,
  onConfirm,
}) {
  const isDelivery = directMode === 'DELIVERY';
  const [step, setStep] = useState(1); // Delivery: 1 = Dados da Entrega, 2 = Pagamento
  const [deliveryPaidNow, setDeliveryPaidNow] = useState(false);
  const [printKitchen, setPrintKitchen] = useState(false);
  const [paymentState, setPaymentState] = useState({
    desconto: discountValue,
    totalLiquido: Math.max(0, subtotal - discountValue),
    pagamentos: [],
    totalTroco: 0,
    isValid: false,
  });

  // Sempre resetar etapa, cobrança e checkbox de cozinha ao abrir o modal
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setDeliveryPaidNow(false);
    setPrintKitchen(false);
  }, [isOpen, directMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const numericDeliveryFee = isDelivery ? Math.max(0, Number(deliveryFee) || 0) : 0;
  const requiresPayNow = !isDelivery || deliveryPaidNow;

  const handleNextDeliveryStep = (e) => {
    e.preventDefault();
    if (!clientName.trim()) {
      toast.warning('Informe o nome do cliente para o delivery.');
      return;
    }
    if (!deliveryAddress.trim()) {
      toast.warning('Informe o endereço completo de entrega.');
      return;
    }
    setPrintKitchen(false);
    setStep(2);
  };

  const handleFinish = () => {
    if (requiresPayNow && !paymentState.isValid) {
      toast.warning('Informe o valor completo do pagamento à vista.');
      return;
    }
    onConfirm?.({
      paymentState,
      deliveryPaidNow,
      printKitchen,
    });
  };

  const showPaymentStep = !isDelivery || step === 2;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border bg-muted/30">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              {isDelivery ? <Bike className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base truncate">
                {isDelivery ? 'Finalizar Delivery' : 'Pagamento — Balcão / Retirada'}
              </h3>
              {isDelivery && (
                <div className="flex items-center gap-2 mt-0.5 text-[11px] font-semibold">
                  <span className={step === 1 ? 'text-primary font-bold' : 'text-muted-foreground'}>
                    1. Dados da Entrega
                  </span>
                  <span className="text-muted-foreground">→</span>
                  <span className={step === 2 ? 'text-primary font-bold' : 'text-muted-foreground'}>
                    2. Pagamento
                  </span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-muted inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isDelivery && step === 1 ? (
            <form id="delivery-step1-form" onSubmit={handleNextDeliveryStep} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-primary" />
                  Nome do Cliente *
                </label>
                <input
                  type="text"
                  placeholder="Ex: Maria Silva"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  autoFocus
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    Celular / WhatsApp
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    placeholder="(00) 00000-0000"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(maskPhoneBR(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground block">
                    Taxa de Entrega
                  </label>
                  <CurrencyInput
                    aria-label="Taxa de entrega"
                    value={deliveryFee}
                    onChange={setDeliveryFee}
                    className="h-10 rounded-xl text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  Endereço Completo *
                </label>
                <input
                  type="text"
                  placeholder="Rua, número, bairro e ponto de referência"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground block">
                  Observação geral (opcional)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  placeholder="Ex: entregar na portaria, troco..."
                  value={orderObs}
                  onChange={(e) => setOrderObs(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              {/* Resumo rápido dos itens */}
              <div className="p-3 rounded-xl border border-border bg-muted/20 flex items-center justify-between text-xs">
                <span className="text-muted-foreground font-semibold">
                  {cart.length} item(ns) no pedido
                </span>
                <span className="font-black text-foreground tabular-nums">
                  {formatCurrency(Math.max(0, subtotal - discountValue + numericDeliveryFee))}
                </span>
              </div>
            </form>
          ) : (
            <>
              {/* Resumo compacto da etapa */}
              <div className="p-3 rounded-xl border border-border bg-muted/20 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-foreground truncate">
                    {clientName.trim() || (isDelivery ? 'Cliente Delivery' : 'Cliente Balcão')}
                  </span>
                  <span className="text-muted-foreground shrink-0">{cart.length} item(ns)</span>
                </div>
                {isDelivery && (
                  <p className="text-muted-foreground truncate">
                    {deliveryAddress}
                    {clientPhone ? ` • ${clientPhone}` : ''}
                  </p>
                )}
              </div>

              {/* Status de cobrança do motoboy no Delivery */}
              {isDelivery && (
                <div className="p-2.5 rounded-xl border border-border bg-muted/20 space-y-1.5">
                  <span className="text-[11px] font-bold uppercase text-muted-foreground block">
                    Cobrança do Motoboy
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDeliveryPaidNow(false)}
                      className={`h-9 rounded-lg border text-xs font-bold transition-all ${
                        !deliveryPaidNow
                          ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400'
                          : 'border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Pagar na entrega
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryPaidNow(true)}
                      className={`h-9 rounded-lg border text-xs font-bold transition-all ${
                        deliveryPaidNow
                          ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                          : 'border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Já pago (PIX/etc)
                    </button>
                  </div>
                </div>
              )}

              <PdvPaymentSection
                subtotal={subtotal}
                deliveryFee={numericDeliveryFee}
                hideDiscount={true}
                externalDiscount={discountValue}
                requiresPaymentNow={requiresPayNow}
                onChange={setPaymentState}
              />

              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={printKitchen}
                  onChange={(e) => setPrintKitchen(e.target.checked)}
                  className="rounded border-border"
                />
                <span>Imprimir comanda de cozinha ao finalizar</span>
              </label>
            </>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-4 border-t border-border bg-card flex items-center justify-between gap-2.5">
          {isDelivery && step === 2 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              disabled={isSubmitting}
              className="h-10 px-4 rounded-xl border border-border hover:bg-muted text-xs font-semibold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-10 px-4 rounded-xl border border-border hover:bg-muted text-xs font-semibold"
            >
              Cancelar
            </button>
          )}

          {showPaymentStep ? (
            <button
              type="button"
              disabled={isSubmitting || (requiresPayNow && !paymentState.isValid)}
              onClick={handleFinish}
              className="flex-1 h-10 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              {isDelivery ? <Send className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>
                {isSubmitting
                  ? 'Registrando...'
                  : isDelivery
                    ? 'Lançar e Enviar p/ Preparo'
                    : 'Finalizar Lançamento'}
              </span>
            </button>
          ) : (
            <button
              type="submit"
              form="delivery-step1-form"
              className="flex-1 h-10 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm"
            >
              <span>Continuar para Pagamento</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
