import { useEffect } from 'react';
import {
  X,
  Printer,
  Send,
  MapPin,
  Clock,
  CreditCard,
  User,
  CheckCircle2,
  ChefHat,
  Bike,
  Ban,
} from 'lucide-react';
import {
  formatCurrency,
  formatOrderPayments,
  formatOrderDateDisplay,
  getOrderNetTotal,
  getOriginLabel,
  isOrderPaid,
  normalizeOrderOrigin,
  ORIGEM_CONFIG,
  ORIGEM_PEDIDO,
  STATUS_CONFIG,
  STATUS_PEDIDO,
} from '@/services/adminOrders';
import { formatPhoneDisplay } from '@/utils/formatters';

export default function OrderDetailsModal({
  pedido,
  isOpen,
  onClose,
  onUpdateStatus,
  onOpenReceipt,
  onNotifyMotoboy,
  onCancelOrder,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !pedido) return null;

  const currentStatus = pedido.normalizedStatus ?? 0;
  const statusCfg = STATUS_CONFIG[currentStatus] || STATUS_CONFIG[0];
  const origem = normalizeOrderOrigin(pedido.normalizedOrigem || pedido.origem);
  const origemCfg = ORIGEM_CONFIG[origem] || ORIGEM_CONFIG.SITE;
  const origemLabel = getOriginLabel(pedido);
  const isDelivery = origem === ORIGEM_PEDIDO.SITE || origem === ORIGEM_PEDIDO.PDV_DELIVERY;
  const isCancelled = currentStatus === STATUS_PEDIDO.CANCELADO;

  const valorItens = Number(pedido.valor) || 0;
  const taxaEntrega = Number(pedido.taxa_entrega) || 0;
  const desconto = Number(pedido.desconto) || 0;
  const totalGeral = getOrderNetTotal(pedido);
  const troco = Number(pedido.troco) || 0;
  const metodoPagamento = formatOrderPayments(pedido);
  const jaPago = isOrderPaid(pedido);
  const dataExibicao = formatOrderDateDisplay(pedido);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header com número do pedido, origem e status */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border bg-muted/30">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="font-extrabold text-lg sm:text-xl tracking-tight">Pedido #{pedido.codigo}</span>
            <span className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border whitespace-nowrap ${origemCfg.badgeClass}`}>
              {origemLabel}
            </span>
            <span className={`px-2.5 py-0.5 sm:py-1 text-xs font-semibold rounded-full border whitespace-nowrap ${statusCfg.badgeClass}`}>
              {statusCfg.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do pedido"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo com scroll */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Dados do Cliente e Entrega / Origem */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <User className="w-4 h-4 shrink-0" />
                <span>Cliente</span>
              </div>
              <p className="font-bold text-base break-words">{pedido.cli_nome || 'Cliente não identificado'}</p>
              {pedido.cpf_cnpj && (
                <p className="text-xs text-muted-foreground">Contato / Doc: {formatPhoneDisplay(pedido.cpf_cnpj)}</p>
              )}
              {(dataExibicao || pedido.hora_str) && (
                <p className="text-xs text-muted-foreground">
                  Data: {dataExibicao} {pedido.hora_str ? `às ${pedido.hora_str.slice(0, 5)}` : ''}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <MapPin className="w-4 h-4 shrink-0" />
                <span>{isDelivery ? 'Endereço de Entrega' : 'Modalidade'}</span>
              </div>
              <p className="text-sm font-medium break-words">
                {isDelivery ? pedido.end_entrega || 'Entrega sem endereço' : origemLabel}
              </p>
              {isDelivery && pedido.end_entrega && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pedido.end_entrega)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-blue-500 hover:underline pt-1"
                >
                  <MapPin className="w-3 h-3 shrink-0" /> Ver no Google Maps
                </a>
              )}
            </div>
          </div>

          {/* Itens do Pedido */}
          <div className="space-y-3">
            <h4 className="font-bold text-xs sm:text-sm uppercase text-muted-foreground tracking-wider">
              Itens do Pedido ({pedido.itens?.length || 0})
            </h4>
            <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
              {pedido.itens && pedido.itens.length > 0 ? (
                pedido.itens.map((item, idx) => (
                  <div key={idx} className="p-3.5 space-y-1 hover:bg-muted/20 transition-colors">
                    <div className="flex justify-between items-start gap-3 font-medium text-sm">
                      <span className="font-bold text-primary min-w-0 flex-1 break-words">
                        {item.quantidade}x <span className="text-foreground">{item.nome}</span>
                      </span>
                      <span className="font-semibold shrink-0 tabular-nums">
                        {formatCurrency(item.valor * item.quantidade)}
                      </span>
                    </div>

                    {item.adicionais && item.adicionais.length > 0 && (
                      <div className="pl-4 pt-1 space-y-0.5 text-xs text-muted-foreground">
                        {item.adicionais.map((adi, aIdx) => (
                          <div key={aIdx} className="flex justify-between gap-2">
                            <span className="min-w-0 break-words">+ {adi.quantidade}x {adi.nome}</span>
                            {adi.valor > 0 && (
                              <span className="shrink-0 tabular-nums">+{formatCurrency(adi.valor * adi.quantidade)}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {item.obs && (
                      <p className="pl-3 text-xs italic text-amber-500 bg-amber-500/5 py-0.5 px-1.5 rounded mt-1 break-words">
                        Obs: {item.obs}
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-sm text-muted-foreground">
                  Nenhum item discriminado neste pedido.
                </div>
              )}
            </div>
          </div>

          {/* Observações Gerais */}
          {pedido.obs && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400">
              <span className="font-bold text-xs uppercase tracking-wide block mb-1">
                Observações:
              </span>
              <p className="text-sm italic break-words">{pedido.obs}</p>
            </div>
          )}

          {/* Resumo Financeiro & Pagamento */}
          <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
            <div className="flex justify-between gap-2 text-sm text-muted-foreground">
              <span>Subtotal Itens</span>
              <span className="tabular-nums">{formatCurrency(valorItens)}</span>
            </div>
            {desconto > 0 && (
              <div className="flex justify-between gap-2 text-sm text-rose-500 font-semibold">
                <span>Desconto</span>
                <span className="tabular-nums">-{formatCurrency(desconto)}</span>
              </div>
            )}
            {taxaEntrega > 0 && (
              <div className="flex justify-between gap-2 text-sm text-muted-foreground">
                <span>Taxa de Entrega</span>
                <span className="text-emerald-500 tabular-nums">+{formatCurrency(taxaEntrega)}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 font-bold text-base sm:text-lg border-t border-border pt-2">
              <span>Total Líquido</span>
              <span className="text-primary tabular-nums">{formatCurrency(totalGeral)}</span>
            </div>
            <div className="flex flex-wrap justify-between items-center gap-2 text-sm pt-2 border-t border-border/50 text-muted-foreground">
              <span className="flex items-center gap-1.5 font-medium">
                <CreditCard className="w-4 h-4 text-primary shrink-0" /> Forma de Pagamento:
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold uppercase text-foreground">{metodoPagamento}</span>
                {isDelivery && !isCancelled && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                      jaPago
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    }`}
                  >
                    {jaPago ? 'Já pago' : 'Cobrar na entrega'}
                  </span>
                )}
              </div>
            </div>
            {Array.isArray(pedido.pagamentos) && pedido.pagamentos.length > 1 && (
              <div className="pt-1 space-y-1 text-xs text-muted-foreground">
                {pedido.pagamentos.map((pg, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>• {formatOrderPayments({ pagamentos: [pg] })}</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(pg.valor)}</span>
                  </div>
                ))}
              </div>
            )}
            {troco > 0 && (
              <div className="flex flex-wrap justify-between gap-2 text-sm text-amber-500 font-semibold">
                <span>Troco para:</span>
                <span className="tabular-nums">{formatCurrency(troco)}</span>
              </div>
            )}
          </div>

          {/* Ações de Mudança de Status (apenas Delivery não cancelado) */}
          {onUpdateStatus && isDelivery && !isCancelled && (
            <div className="space-y-2">
              <h4 className="font-bold text-xs uppercase text-muted-foreground tracking-wider">
                Avançar Etapa do Delivery
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.PENDENTE)}
                  disabled={currentStatus === STATUS_PEDIDO.PENDENTE}
                  className={`p-2.5 min-h-[58px] rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 text-center transition-all disabled:cursor-default ${
                    currentStatus === STATUS_PEDIDO.PENDENTE
                      ? 'border-amber-500 bg-amber-500/20 text-amber-500 ring-2 ring-amber-500/30'
                      : 'border-border hover:bg-muted text-muted-foreground'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>Pendente</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.EM_PREPARO)}
                  disabled={currentStatus === STATUS_PEDIDO.EM_PREPARO}
                  className={`p-2.5 min-h-[58px] rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 text-center transition-all disabled:cursor-default ${
                    currentStatus === STATUS_PEDIDO.EM_PREPARO
                      ? 'border-blue-500 bg-blue-500/20 text-blue-500 ring-2 ring-blue-500/30'
                      : 'border-border hover:bg-muted text-muted-foreground'
                  }`}
                >
                  <ChefHat className="w-4 h-4" />
                  <span>Em Preparo</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.SAIU_ENTREGA)}
                  disabled={currentStatus === STATUS_PEDIDO.SAIU_ENTREGA}
                  className={`p-2.5 min-h-[58px] rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 text-center transition-all disabled:cursor-default ${
                    currentStatus === STATUS_PEDIDO.SAIU_ENTREGA
                      ? 'border-purple-500 bg-purple-500/20 text-purple-500 ring-2 ring-purple-500/30'
                      : 'border-border hover:bg-muted text-muted-foreground'
                  }`}
                >
                  <Bike className="w-4 h-4" />
                  <span>Saiu p/ Entrega</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.ENTREGUE)}
                  disabled={currentStatus === STATUS_PEDIDO.ENTREGUE}
                  className={`p-2.5 min-h-[58px] rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 text-center transition-all disabled:cursor-default ${
                    currentStatus === STATUS_PEDIDO.ENTREGUE
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-500 ring-2 ring-emerald-500/30'
                      : 'border-border hover:bg-muted text-muted-foreground'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Entregue</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-4 border-t border-border bg-card flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenReceipt(pedido, 'receipt')}
              className="h-10 px-3.5 text-xs font-semibold rounded-lg border border-border hover:bg-muted flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-primary shrink-0" />
              <span>Comprovante</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenReceipt(pedido, 'kitchen')}
              className="h-10 px-3.5 text-xs font-semibold rounded-lg border border-border hover:bg-muted flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ChefHat className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Cozinha</span>
            </button>
            {onNotifyMotoboy && isDelivery && !isCancelled && (
              <button
                type="button"
                onClick={() => onNotifyMotoboy(pedido)}
                className="h-10 px-3.5 text-xs font-semibold rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>WhatsApp Motoboy</span>
              </button>
            )}
            {onCancelOrder && !isCancelled && (
              <button
                type="button"
                onClick={() => onCancelOrder(pedido)}
                className="h-10 px-3.5 text-xs font-semibold rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Ban className="w-4 h-4 shrink-0" />
                <span>Cancelar Pedido</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 text-xs font-medium rounded-lg bg-muted text-muted-foreground hover:bg-muted/80 transition-colors w-full sm:w-auto"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
