import React from 'react';
import { 
  X, Printer, Send, MapPin, Clock, CreditCard, User, 
  CheckCircle2, ArrowRight, ChefHat, Bike, PhoneCall 
} from 'lucide-react';
import { 
  formatCurrency, 
  formatPaymentMethod, 
  STATUS_CONFIG, 
  STATUS_PEDIDO 
} from '@/services/adminOrders';

export default function OrderDetailsModal({
  pedido,
  isOpen,
  onClose,
  onUpdateStatus,
  onOpenReceipt,
  onNotifyMotoboy,
}) {
  if (!isOpen || !pedido) return null;

  const currentStatus = pedido.normalizedStatus ?? 0;
  const statusCfg = STATUS_CONFIG[currentStatus] || STATUS_CONFIG[0];

  const valorItens = Number(pedido.valor) || 0;
  const taxaEntrega = Number(pedido.taxa_entrega) || 0;
  const totalGeral = valorItens + taxaEntrega;
  const troco = Number(pedido.troco) || 0;
  const metodoPagamento = formatPaymentMethod(pedido.tipo_pgm);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header com número do pedido e status */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-xl tracking-tight">Pedido #{pedido.codigo}</span>
            <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${statusCfg.badgeClass}`}>
              {statusCfg.label}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo com scroll */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Dados do Cliente e Entrega */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-2">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <User className="w-4 h-4" />
                <span>Cliente</span>
              </div>
              <p className="font-bold text-base">{pedido.cli_nome || 'Cliente não identificado'}</p>
              {pedido.cpf_cnpj && (
                <p className="text-xs text-muted-foreground">CPF/CNPJ: {pedido.cpf_cnpj}</p>
              )}
            </div>

            <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-2">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <MapPin className="w-4 h-4" />
                <span>Endereço de Entrega</span>
              </div>
              <p className="text-sm font-medium">{pedido.end_entrega || 'Retirada no estabelecimento'}</p>
              {pedido.end_entrega && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pedido.end_entrega)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-blue-500 hover:underline pt-1"
                >
                  <MapPin className="w-3 h-3" /> Ver no Google Maps
                </a>
              )}
            </div>
          </div>

          {/* Itens do Pedido */}
          <div className="space-y-3">
            <h4 className="font-bold text-sm uppercase text-muted-foreground tracking-wider">
              Itens do Pedido ({pedido.itens?.length || 0})
            </h4>
            <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
              {pedido.itens && pedido.itens.length > 0 ? (
                pedido.itens.map((item, idx) => (
                  <div key={idx} className="p-3.5 space-y-1 hover:bg-muted/20 transition-colors">
                    <div className="flex justify-between items-start font-medium text-sm">
                      <span className="font-bold text-primary">
                        {item.quantidade}x <span className="text-foreground">{item.nome}</span>
                      </span>
                      <span className="font-semibold">{formatCurrency(item.valor * item.quantidade)}</span>
                    </div>

                    {item.adicionais && item.adicionais.length > 0 && (
                      <div className="pl-4 pt-1 space-y-0.5 text-xs text-muted-foreground">
                        {item.adicionais.map((adi, aIdx) => (
                          <div key={aIdx} className="flex justify-between">
                            <span>+ {adi.quantidade}x {adi.nome}</span>
                            {adi.valor > 0 && <span>+{formatCurrency(adi.valor * adi.quantidade)}</span>}
                          </div>
                        ))}
                      </div>
                    )}

                    {item.obs && (
                      <p className="pl-3 text-xs italic text-amber-500 bg-amber-500/5 py-0.5 px-1.5 rounded mt-1">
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

          {/* Observações Gerais do Pedido */}
          {pedido.obs && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400">
              <span className="font-bold text-xs uppercase tracking-wide block mb-1">
                Observações do Cliente:
              </span>
              <p className="text-sm italic">{pedido.obs}</p>
            </div>
          )}

          {/* Resumo Financeiro & Pagamento */}
          <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Subtotal Itens</span>
              <span>{formatCurrency(valorItens)}</span>
            </div>
            {taxaEntrega > 0 && (
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Taxa de Entrega</span>
                <span className="text-emerald-500">+{formatCurrency(taxaEntrega)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-lg border-t border-border pt-2">
              <span>Total do Pedido</span>
              <span className="text-primary">{formatCurrency(totalGeral)}</span>
            </div>
            <div className="flex justify-between items-center text-sm pt-2 border-t border-border/50 text-muted-foreground">
              <span className="flex items-center gap-1.5 font-medium">
                <CreditCard className="w-4 h-4 text-primary" /> Forma de Pagamento:
              </span>
              <span className="font-bold uppercase text-foreground">{metodoPagamento}</span>
            </div>
            {troco > 0 && (
              <div className="flex justify-between text-sm text-amber-500 font-semibold">
                <span>Troco solicitado para:</span>
                <span>{formatCurrency(troco)}</span>
              </div>
            )}
          </div>

          {/* Ações de Mudança de Status */}
          <div className="space-y-2">
            <h4 className="font-bold text-xs uppercase text-muted-foreground tracking-wider">
              Avançar Etapa do Pedido
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.PENDENTE)}
                disabled={currentStatus === STATUS_PEDIDO.PENDENTE}
                className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all ${
                  currentStatus === STATUS_PEDIDO.PENDENTE
                    ? 'border-amber-500 bg-amber-500/20 text-amber-500 ring-2 ring-amber-500/30'
                    : 'border-border hover:bg-muted text-muted-foreground'
                }`}
              >
                <Clock className="w-4 h-4" />
                Pendente
              </button>

              <button
                onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.EM_PREPARO)}
                disabled={currentStatus === STATUS_PEDIDO.EM_PREPARO}
                className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all ${
                  currentStatus === STATUS_PEDIDO.EM_PREPARO
                    ? 'border-blue-500 bg-blue-500/20 text-blue-500 ring-2 ring-blue-500/30'
                    : 'border-border hover:bg-muted text-muted-foreground'
                }`}
              >
                <ChefHat className="w-4 h-4" />
                Em Preparo
              </button>

              <button
                onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.SAIU_ENTREGA)}
                disabled={currentStatus === STATUS_PEDIDO.SAIU_ENTREGA}
                className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all ${
                  currentStatus === STATUS_PEDIDO.SAIU_ENTREGA
                    ? 'border-purple-500 bg-purple-500/20 text-purple-500 ring-2 ring-purple-500/30'
                    : 'border-border hover:bg-muted text-muted-foreground'
                }`}
              >
                <Bike className="w-4 h-4" />
                Saiu p/ Entrega
              </button>

              <button
                onClick={() => onUpdateStatus(pedido, STATUS_PEDIDO.ENTREGUE)}
                disabled={currentStatus === STATUS_PEDIDO.ENTREGUE}
                className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all ${
                  currentStatus === STATUS_PEDIDO.ENTREGUE
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-500 ring-2 ring-emerald-500/30'
                    : 'border-border hover:bg-muted text-muted-foreground'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                Entregue
              </button>
            </div>
          </div>
        </div>

        {/* Rodapé com botões de impressão e motoboy */}
        <div className="p-4 border-t border-border bg-card flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenReceipt(pedido)}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-border hover:bg-muted flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4 text-primary" />
              Imprimir Comanda
            </button>
            <button
              onClick={() => onNotifyMotoboy(pedido)}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center gap-1.5 transition-colors"
            >
              <Send className="w-4 h-4" />
              WhatsApp Motoboy
            </button>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-muted text-muted-foreground hover:bg-muted/80 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
