import React from 'react';
import { Printer, X } from 'lucide-react';
import { formatCurrency, formatPaymentMethod } from '@/services/adminOrders';
import logo2 from '@/assets/logo_2.jpg';

export default function ThermalReceiptModal({ pedido, isOpen, onClose }) {
  if (!isOpen || !pedido) return null;

  const handlePrint = () => {
    window.print();
  };

  const valorItens = Number(pedido.valor) || 0;
  const taxaEntrega = Number(pedido.taxa_entrega) || 0;
  const totalGeral = valorItens + taxaEntrega;
  const troco = Number(pedido.troco) || 0;
  const metodoPagamento = formatPaymentMethod(pedido.tipo_pgm);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      {/* Container não impresso com ações */}
      <div className="bg-card text-card-foreground border border-border rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header do modal */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/40 print:hidden">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-sm">Comanda Térmica (80mm)</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pré-visualização da Comanda */}
        <div className="flex-1 overflow-y-auto p-4 bg-muted/20 flex justify-center">
          <div
            id="printable-receipt"
            className="w-[300px] bg-white text-black p-4 font-mono text-xs shadow-md border border-neutral-300 leading-tight print:w-full print:border-none print:shadow-none print:p-0"
          >
            {/* Cabeçalho */}
            <div className="text-center border-b border-dashed border-black pb-3 mb-2">
              <div className="w-16 h-16 mx-auto mb-1.5 flex items-center justify-center">
                <img src={logo2} alt="Doces Ivone" className="w-full h-full object-contain" />
              </div>
              <h1 className="text-base font-black uppercase tracking-wider">DOCES IVONE</h1>
              <p className="text-[10px]">COMPROVANTE DE PEDIDO</p>
              <div className="my-2 border border-black py-1 px-2 font-bold text-lg inline-block">
                PEDIDO #{pedido.codigo}
              </div>
              <p className="text-[10px]">
                {pedido.data ? new Date(pedido.data).toLocaleDateString('pt-BR') : ''}
              </p>
            </div>

            {/* Dados do Cliente e Entrega */}
            <div className="border-b border-dashed border-black pb-2 mb-2 text-[11px]">
              <div className="font-bold text-xs uppercase">{pedido.cli_nome || 'Cliente Balcão'}</div>
              <div className="mt-1">
                <span className="font-bold">Entrega: </span>
                <span>{pedido.end_entrega || 'Retirada no Local'}</span>
              </div>
            </div>

            {/* Itens do Pedido */}
            <div className="border-b border-dashed border-black pb-2 mb-2">
              <div className="font-bold text-[11px] mb-1 uppercase">ITENS DO PEDIDO</div>
              <div className="space-y-2">
                {pedido.itens && pedido.itens.length > 0 ? (
                  pedido.itens.map((item, idx) => (
                    <div key={idx} className="border-b border-dotted border-neutral-300 pb-1">
                      <div className="flex justify-between font-bold">
                        <span>{item.quantidade}x {item.nome}</span>
                        <span>{formatCurrency(item.valor * item.quantidade)}</span>
                      </div>
                      {/* Adicionais do item se houver */}
                      {item.adicionais && item.adicionais.length > 0 && (
                        <div className="pl-3 text-[10px] text-neutral-700">
                          {item.adicionais.map((adi, aIdx) => (
                            <div key={aIdx} className="flex justify-between">
                              <span>+ {adi.quantidade}x {adi.nome}</span>
                              {adi.valor > 0 && <span>+{formatCurrency(adi.valor * adi.quantidade)}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                      {item.obs && (
                        <div className="pl-2 text-[10px] italic text-neutral-600">
                          Obs: {item.obs}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="italic text-[10px]">Nenhum item discriminado</div>
                )}
              </div>
            </div>

            {/* Totais e Pagamento */}
            <div className="border-b border-dashed border-black pb-2 mb-2 text-[11px] space-y-1">
              <div className="flex justify-between">
                <span>Subtotal Itens:</span>
                <span>{formatCurrency(valorItens)}</span>
              </div>
              {taxaEntrega > 0 && (
                <div className="flex justify-between">
                  <span>Taxa de Entrega:</span>
                  <span>+{formatCurrency(taxaEntrega)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black border-t border-black pt-1 mt-1">
                <span>TOTAL A PAGAR:</span>
                <span>{formatCurrency(totalGeral)}</span>
              </div>
              <div className="pt-1 flex justify-between">
                <span className="font-bold">Forma de Pgto:</span>
                <span className="font-bold uppercase">{metodoPagamento}</span>
              </div>
              {troco > 0 && (
                <div className="flex justify-between text-neutral-800">
                  <span>Troco para:</span>
                  <span className="font-bold">{formatCurrency(troco)}</span>
                </div>
              )}
            </div>

            {/* Observações Gerais */}
            {pedido.obs && (
              <div className="border-b border-dashed border-black pb-2 mb-2 text-[10px]">
                <span className="font-bold">OBSERVAÇÕES:</span>
                <p className="italic uppercase mt-0.5">{pedido.obs}</p>
              </div>
            )}

            {/* Rodapé */}
            <div className="text-center text-[9px] pt-1 text-neutral-600">
              Obrigado pela preferência!
            </div>
          </div>
        </div>

        {/* Rodapé do Modal com Botões de Ação */}
        <div className="p-3 border-t border-border bg-card flex justify-end gap-2 print:hidden">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-border hover:bg-muted transition-colors"
          >
            Fechar
          </button>
          <button
            onClick={handlePrint}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1.5 shadow"
          >
            <Printer className="w-4 h-4" />
            Imprimir Comanda
          </button>
        </div>
      </div>

      {/* Estilos dedicados de impressão */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-receipt, #printable-receipt * {
            visibility: visible;
          }
          #printable-receipt {
            position: fixed;
            left: 0;
            top: 0;
            width: 80mm !important;
            margin: 0 !important;
            padding: 2mm !important;
            box-shadow: none !important;
            border: none !important;
          }
        }
      `}</style>
    </div>
  );
}
