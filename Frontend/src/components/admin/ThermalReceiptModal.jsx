import { useEffect, useState } from 'react';
import { Printer, X, ChefHat, Receipt } from 'lucide-react';
import {
  formatCurrency,
  formatOrderPayments,
  formatOrderDateDisplay,
  getOrderNetTotal,
  getOriginLabel,
  normalizeOrderOrigin,
  ORIGEM_PEDIDO,
} from '@/services/adminOrders';
import { formatPhoneDisplay } from '@/utils/formatters';
import logoInverso from '@/assets/logo_inverso.jpeg';

export default function ThermalReceiptModal({
  pedido,
  isOpen,
  onClose,
  mode = 'receipt', // 'receipt' | 'kitchen' | 'conference'
  titleOverride = '',
  itensOverride = null,
}) {
  const [activeMode, setActiveMode] = useState(mode);

  useEffect(() => {
    setActiveMode(mode);
  }, [mode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !pedido) return null;

  const handlePrint = () => {
    window.print();
  };

  const isKitchen = activeMode === 'kitchen';
  const isConference = activeMode === 'conference';
  const itens = Array.isArray(itensOverride) ? itensOverride : pedido.itens || [];

  const valorItens = Number(pedido.valor) || 0;
  const taxaEntrega = Number(pedido.taxa_entrega) || 0;
  const desconto = Number(pedido.desconto) || 0;
  const totalGeral = getOrderNetTotal(pedido);
  const troco = Number(pedido.troco) || 0;
  const metodoPagamento = formatOrderPayments(pedido);
  const origem = normalizeOrderOrigin(pedido.origem || pedido.normalizedOrigem);
  const origemLabel = getOriginLabel(pedido);
  const isDelivery = origem === ORIGEM_PEDIDO.SITE || origem === ORIGEM_PEDIDO.PDV_DELIVERY;
  const dataExibicao = formatOrderDateDisplay(pedido) || new Date().toLocaleDateString('pt-BR');
  const horaExibicao = pedido.hora_str || '';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div className="bg-card text-card-foreground border border-border rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header do modal */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-border bg-muted/40 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            {isKitchen ? (
              <ChefHat className="w-5 h-5 text-amber-500 shrink-0" />
            ) : (
              <Printer className="w-5 h-5 text-primary shrink-0" />
            )}
            <h3 className="font-semibold text-sm truncate">
              {titleOverride ||
                (isKitchen
                  ? 'Comanda de Cozinha (80mm)'
                  : isConference
                    ? 'Conferência de Mesa (80mm)'
                    : 'Comprovante (80mm)')}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isConference && !itensOverride && (
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveMode('receipt')}
                  className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors ${
                    !isKitchen ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Receipt className="w-3 h-3" />
                  <span>Cupom</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('kitchen')}
                  className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors ${
                    isKitchen ? 'bg-amber-500 text-amber-950' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ChefHat className="w-3 h-3" />
                  <span>Cozinha</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar comanda"
              className="h-8 w-8 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Pré-visualização da Comanda */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-muted/20 flex justify-center items-start">
          <div
            id="printable-receipt"
            className="w-full max-w-[300px] h-fit shrink-0 break-words bg-white text-black p-3.5 sm:p-4 font-mono text-xs font-bold shadow-md border border-black leading-snug print:w-full print:max-w-none print:border-none print:shadow-none print:p-0"
          >
            {isKitchen ? (
              <>
                {/* Cabeçalho Cozinha (sem valores) */}
                <div className="text-center border-b-2 border-dashed border-black pb-2.5 mb-2.5 text-black">
                  <p className="text-xs font-black uppercase tracking-widest text-black">DOCES IVONE - COZINHA</p>
                  <div className="my-2 border-2 border-black py-1.5 px-2 font-black text-xl uppercase text-black">
                    {origemLabel}
                  </div>
                  <div className="flex justify-between text-xs font-bold text-black mt-1">
                    <span>PEDIDO #{pedido.codigo || '-'}</span>
                    <span>{horaExibicao || dataExibicao}</span>
                  </div>
                  {pedido.cli_nome && (
                    <p className="text-xs font-extrabold uppercase mt-1 text-left text-black">
                      Cliente: {pedido.cli_nome}
                    </p>
                  )}
                </div>

                {/* Itens Cozinha */}
                <div className="border-b-2 border-dashed border-black pb-2.5 mb-2.5 space-y-2.5 text-black">
                  <div className="font-black text-xs uppercase text-black">ITENS PARA PREPARO</div>
                  {itens.length > 0 ? (
                    itens.map((item, idx) => (
                      <div key={idx} className="border-b border-dotted border-black pb-2">
                        <div className="text-sm font-black leading-snug text-black">
                          {item.quantidade}x {item.nome}
                        </div>
                        {item.adicionais && item.adicionais.length > 0 && (
                          <div className="pl-3 mt-0.5 text-xs font-bold text-black">
                            {item.adicionais.map((adi, aIdx) => (
                              <div key={aIdx}>+ {adi.quantidade}x {adi.nome}</div>
                            ))}
                          </div>
                        )}
                        {item.obs && (
                          <div className="mt-1 px-1.5 py-0.5 border-2 border-black text-xs font-black uppercase text-black">
                            OBS: {item.obs}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-xs font-bold text-black">Nenhum item listado</div>
                  )}
                </div>

                {pedido.obs && (
                  <div className="border-2 border-black p-1.5 text-xs font-black uppercase text-black">
                    OBS GERAL: {pedido.obs}
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Cabeçalho Cupom / Conferência */}
                <div className="text-center border-b-2 border-dashed border-black pb-3 mb-2 text-black">
                  <div className="w-28 h-16 mx-auto mb-2 rounded-xl overflow-hidden bg-black flex items-center justify-center px-1.5">
                    <img src={logoInverso} alt="Doces Ivone" className="w-full h-full object-cover object-center" />
                  </div>
                  <h1 className="text-base font-black uppercase tracking-wider text-black">DOCES IVONE</h1>
                  <p className="text-xs font-black uppercase text-black">
                    {isConference ? 'CONFERÊNCIA DE MESA (EM ABERTO)' : 'COMPROVANTE DE PEDIDO'}
                  </p>
                  <div className="my-2 border-2 border-black py-1 px-2 font-black text-base inline-block text-black">
                    #{pedido.codigo} — {origemLabel.toUpperCase()}
                  </div>
                  <p className="text-xs font-bold text-black">
                    {dataExibicao} {horaExibicao ? `às ${horaExibicao}` : ''}
                  </p>
                </div>

                {/* Dados do Cliente e Entrega */}
                <div className="border-b-2 border-dashed border-black pb-2 mb-2 text-xs font-bold text-black">
                  <div className="font-black text-[13px] uppercase text-black">{pedido.cli_nome || 'Cliente Balcão'}</div>
                  {pedido.cpf_cnpj && (
                    <div className="mt-0.5">
                      <span className="font-black">Tel: </span>
                      <span>{formatPhoneDisplay(pedido.cpf_cnpj)}</span>
                    </div>
                  )}
                  {isDelivery && (
                    <div className="mt-1">
                      <span className="font-black">Endereço: </span>
                      <span>{pedido.end_entrega || 'Entrega'}</span>
                    </div>
                  )}
                </div>

                {/* Itens do Pedido */}
                <div className="border-b-2 border-dashed border-black pb-2 mb-2 text-black">
                  <div className="font-black text-xs mb-1 uppercase text-black">ITENS DO PEDIDO</div>
                  <div className="space-y-2">
                    {itens.length > 0 ? (
                      itens.map((item, idx) => (
                        <div key={idx} className="border-b border-dotted border-black pb-1">
                          <div className="flex justify-between text-xs font-extrabold gap-2 text-black">
                            <span>{item.quantidade}x {item.nome}</span>
                            <span>{formatCurrency(item.valor * item.quantidade)}</span>
                          </div>
                          {item.adicionais && item.adicionais.length > 0 && (
                            <div className="pl-3 text-xs font-bold text-black">
                              {item.adicionais.map((adi, aIdx) => (
                                <div key={aIdx} className="flex justify-between">
                                  <span>+ {adi.quantidade}x {adi.nome}</span>
                                  {adi.valor > 0 && (
                                    <span>+{formatCurrency(adi.valor * adi.quantidade)}</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          {item.obs && (
                            <div className="pl-2 text-xs font-bold text-black">
                              Obs: {item.obs}
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="text-xs font-bold text-black">Nenhum item discriminado</div>
                    )}
                  </div>
                </div>

                {/* Totais e Pagamento */}
                <div className="border-b-2 border-dashed border-black pb-2 mb-2 text-xs font-bold text-black space-y-1">
                  <div className="flex justify-between">
                    <span>Subtotal Itens:</span>
                    <span>{formatCurrency(valorItens)}</span>
                  </div>
                  {desconto > 0 && (
                    <div className="flex justify-between font-extrabold">
                      <span>Desconto:</span>
                      <span>-{formatCurrency(desconto)}</span>
                    </div>
                  )}
                  {taxaEntrega > 0 && (
                    <div className="flex justify-between">
                      <span>Taxa de Entrega:</span>
                      <span>+{formatCurrency(taxaEntrega)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[15px] font-black border-t-2 border-black pt-1.5 mt-1.5 text-black">
                    <span>{isConference ? 'TOTAL PARCIAL:' : 'TOTAL:'}</span>
                    <span>{formatCurrency(totalGeral)}</span>
                  </div>

                  {isConference ? (
                    <div className="pt-1 text-center font-black border-2 border-black py-1 mt-1 text-black">
                      CONTA EM ABERTO — NÃO É RECIBO FISCAL
                    </div>
                  ) : (
                    <>
                      <div className="pt-1 flex justify-between gap-2 text-xs text-black">
                        <span className="font-extrabold">Pgto:</span>
                        <span className="font-black uppercase text-right">{metodoPagamento}</span>
                      </div>
                      {Array.isArray(pedido.pagamentos) && pedido.pagamentos.length > 1 && (
                        <div className="pl-2 space-y-0.5 text-xs font-bold text-black">
                          {pedido.pagamentos.map((pg, i) => (
                            <div key={i} className="flex justify-between">
                              <span>• {formatOrderPayments({ pagamentos: [pg] })}</span>
                              <span>{formatCurrency(pg.valor)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {troco > 0 && (
                        <div className="flex justify-between text-xs font-bold text-black">
                          <span>Troco:</span>
                          <span className="font-extrabold">{formatCurrency(troco)}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Observações Gerais */}
                {pedido.obs && (
                  <div className="border-b-2 border-dashed border-black pb-2 mb-2 text-xs font-bold text-black">
                    <span className="font-black">OBSERVAÇÕES:</span>
                    <p className="uppercase font-bold mt-0.5 text-black">{pedido.obs}</p>
                  </div>
                )}

                {/* Rodapé */}
                <div className="text-center text-xs font-bold pt-1 text-black">
                  Obrigado pela preferência!
                </div>
              </>
            )}
          </div>
        </div>

        {/* Rodapé do Modal com Botões de Ação */}
        <div className="p-3 border-t border-border bg-card flex flex-col-reverse sm:flex-row sm:justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 text-xs font-medium rounded-lg border border-border hover:bg-muted transition-colors w-full sm:w-auto"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="h-10 px-4 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 flex items-center justify-center gap-1.5 shadow w-full sm:w-auto"
          >
            <Printer className="w-4 h-4" />
            {isKitchen ? 'Imprimir Cozinha' : 'Imprimir Comanda'}
          </button>
        </div>
      </div>

      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-receipt, #printable-receipt * {
            visibility: visible;
            color: #000000 !important;
            border-color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #printable-receipt {
            position: fixed;
            left: 0;
            top: 0;
            width: 80mm !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 2mm !important;
            font-weight: 700 !important;
            box-shadow: none !important;
            border: none !important;
          }
        }
      `}</style>
    </div>
  );
}
