import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {
  X,
  Plus,
  Trash2,
  Printer,
  ChefHat,
  CheckCircle2,
  CreditCard,
  Utensils,
  Minus,
  Send,
} from 'lucide-react';
import PdvCatalog from './PdvCatalog';
import PdvPaymentSection from './PdvPaymentSection';
import { AdminPdvService } from '@/services/adminPdv';
import { formatCurrency } from '@/services/adminOrders';

export default function MesaAccountModal({
  mesa,
  isOpen,
  onClose,
  categories = [],
  products = [],
  onRefreshMesas,
  onOpenReceipt,
}) {
  const [conta, setConta] = useState(null);
  const [loadingConta, setLoadingConta] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Carrinho da nova rodada
  const [roundItems, setRoundItems] = useState([]);
  const [clientName, setClientName] = useState('');
  const [printKitchenOnLaunch, setPrintKitchenOnLaunch] = useState(false);

  // Etapa de fechamento e confirmação de cancelamento de item
  const [isClosingMode, setIsClosingMode] = useState(false);
  const [itemToRemove, setItemToRemove] = useState(null);
  const [paymentState, setPaymentState] = useState({
    desconto: 0,
    totalLiquido: 0,
    pagamentos: [],
    totalTroco: 0,
    isValid: false,
  });

  const loadConta = useCallback(async () => {
    if (!mesa?.codigo) return;
    setLoadingConta(true);
    try {
      const data = await AdminPdvService.getMesaConta(mesa.codigo);
      setConta(data);
      if (data?.pedido?.cli_nome) {
        setClientName(data.pedido.cli_nome);
      } else {
        setClientName('');
      }
    } catch (err) {
      toast.error(`Erro ao carregar conta da mesa: ${err.message}`);
    } finally {
      setLoadingConta(false);
    }
  }, [mesa?.codigo]);

  useEffect(() => {
    if (!isOpen || !mesa?.codigo) return;
    setRoundItems([]);
    setIsClosingMode(false);
    setPrintKitchenOnLaunch(false);
    setItemToRemove(null);
    loadConta();
  }, [isOpen, mesa?.codigo, loadConta]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !itemToRemove) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, itemToRemove]);

  if (!isOpen || !mesa) return null;

  const pedidoAberto = conta?.aberta ? conta.pedido : null;
  const itensAtuais = pedidoAberto?.itens || [];
  const subtotalAtual = Number(pedidoAberto?.valor) || 0;

  const handleAddRoundItem = (newItem) => {
    setRoundItems((prev) => {
      const hasCustom = (newItem.adicionais?.length || 0) > 0 || Boolean(newItem.obs);
      if (!hasCustom) {
        const existingIdx = prev.findIndex(
          (it) =>
            it.pro === newItem.pro &&
            it.nome === newItem.nome &&
            Number(it.valor) === Number(newItem.valor) &&
            (it.adicionais?.length || 0) === 0 &&
            !it.obs
        );
        if (existingIdx >= 0) {
          return prev.map((it, i) =>
            i === existingIdx ? { ...it, quantidade: it.quantidade + newItem.quantidade } : it
          );
        }
      }
      return [...prev, { ...newItem, _tempId: `${Date.now()}-${Math.random()}` }];
    });
  };

  const handleRoundQty = (idx, delta) => {
    setRoundItems((prev) =>
      prev
        .map((it, i) => (i === idx ? { ...it, quantidade: it.quantidade + delta } : it))
        .filter((it) => it.quantidade > 0)
    );
  };

  const calcItemTotal = (item) => {
    const base = (Number(item.valor) || 0) * (Number(item.quantidade) || 1);
    const adis = (item.adicionais || []).reduce(
      (acc, a) => acc + (Number(a.valor) || 0) * (Number(a.quantidade) || 1),
      0
    );
    return base + adis;
  };

  const roundTotal = roundItems.reduce((acc, it) => acc + calcItemTotal(it), 0);

  const handleLaunchRound = async () => {
    if (roundItems.length === 0) return;
    setSubmitting(true);
    try {
      const res = await AdminPdvService.addMesaItens(mesa.codigo, {
        cli_nome: clientName.trim() || undefined,
        itens: roundItems.map((it) => {
          const copy = { ...it };
          delete copy._tempId;
          return copy;
        }),
      });
      const shouldPrintKitchen = printKitchenOnLaunch;
      setRoundItems([]);
      setPrintKitchenOnLaunch(false);
      setConta(res);
      await onRefreshMesas?.();
      toast.success('Itens lançados na mesa.');

      if (shouldPrintKitchen && res?.pedido) {
        onOpenReceipt?.(res.pedido, {
          mode: 'kitchen',
          titleOverride: `Comanda Cozinha - ${mesa.nome}`,
          itensOverride: res.itens_lancados || res.pedido.itens,
        });
      }
    } catch (err) {
      toast.error(`Erro ao lançar itens na mesa: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRemoveExistingItem = async () => {
    if (!itemToRemove) return;
    setSubmitting(true);
    try {
      const res = await AdminPdvService.removeMesaItem(mesa.codigo, itemToRemove.codigo);
      setItemToRemove(null);
      setConta(res);
      await onRefreshMesas?.();
      toast.success('Item cancelado da mesa.');
    } catch (err) {
      toast.error(`Erro ao remover item: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCloseAccount = async () => {
    if (!paymentState.isValid) {
      toast.warning('Informe o pagamento completo antes de fechar a conta.');
      return;
    }
    setSubmitting(true);
    try {
      const closedOrder = await AdminPdvService.fecharMesa(mesa.codigo, {
        desconto: paymentState.desconto,
        cli_nome: clientName.trim() || undefined,
        pagamentos: paymentState.pagamentos.map((p) => ({
          tipo_pgm: p.tipo_pgm,
          valor: p.valor,
          troco: p.troco,
        })),
      });
      await onRefreshMesas?.();
      toast.success(`Conta da ${mesa.nome} fechada com sucesso!`);
      onClose();
      if (closedOrder) {
        onOpenReceipt?.(closedOrder, { mode: 'receipt' });
      }
    } catch (err) {
      toast.error(`Erro ao fechar conta: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-4 backdrop-blur-sm"
    >
      <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-6xl w-full max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Utensils className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-base sm:text-lg truncate">{mesa.nome}</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    pedidoAberto
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  {pedidoAberto ? `Conta #${pedidoAberto.codigo}` : 'Livre'}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Lance novos pedidos durante o consumo e feche a conta no pagamento
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela da mesa"
            className="h-9 w-9 rounded-lg text-muted-foreground hover:bg-muted inline-flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo 2 colunas */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border">
          {/* Esquerda: Catálogo (ou resumo do fechamento) */}
          <div className="lg:col-span-7 p-4 sm:p-5 overflow-y-auto">
            {isClosingMode ? (
              <div className="max-w-md mx-auto space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-base">Fechar Conta — {mesa.nome}</h4>
                  <button
                    type="button"
                    onClick={() => setIsClosingMode(false)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Voltar aos itens
                  </button>
                </div>

                <PdvPaymentSection
                  subtotal={subtotalAtual}
                  deliveryFee={0}
                  requiresPaymentNow={true}
                  onChange={setPaymentState}
                />

                <button
                  type="button"
                  disabled={submitting || !paymentState.isValid}
                  onClick={handleConfirmCloseAccount}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow transition-all disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Fechando...' : 'Confirmar Pagamento e Liberar Mesa'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase text-muted-foreground tracking-wider">
                  Adicionar Itens à Mesa
                </h4>
                <PdvCatalog
                  categories={categories}
                  products={products}
                  onAddItem={handleAddRoundItem}
                  compact
                />
              </div>
            )}
          </div>

          {/* Direita: Nova Rodada + Consumo Aberto */}
          <div className="lg:col-span-5 p-4 sm:p-5 bg-muted/10 flex flex-col gap-4 overflow-y-auto">
            {/* Identificação opcional do cliente na mesa */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-muted-foreground">
                Nome do Cliente / Referência (opcional)
              </label>
              <input
                type="text"
                placeholder={`Ex: ${mesa.nome} - João`}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Carrinho da Nova Rodada */}
            {roundItems.length > 0 && !isClosingMode && (
              <div className="p-3.5 rounded-xl border-2 border-primary/40 bg-primary/5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-primary uppercase">
                    Nova Rodada ({roundItems.length})
                  </span>
                  <span className="text-xs font-black text-primary tabular-nums">
                    +{formatCurrency(roundTotal)}
                  </span>
                </div>

                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {roundItems.map((it, idx) => (
                    <div key={it._tempId || idx} className="text-xs bg-card p-2 rounded-lg border border-border">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold truncate flex-1">{it.nome}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRoundQty(idx, -1)}
                            className="h-6 w-6 rounded border border-border hover:bg-muted inline-flex items-center justify-center"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center font-bold tabular-nums">{it.quantidade}</span>
                          <button
                            type="button"
                            onClick={() => handleRoundQty(idx, 1)}
                            className="h-6 w-6 rounded border border-border hover:bg-muted inline-flex items-center justify-center"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-bold tabular-nums w-16 text-right">
                          {formatCurrency(calcItemTotal(it))}
                        </span>
                      </div>
                      {it.adicionais?.length > 0 && (
                        <div className="text-[10px] text-muted-foreground pl-2 mt-0.5">
                          {it.adicionais.map((a, i) => (
                            <span key={i} className="mr-2">+ {a.nome}</span>
                          ))}
                        </div>
                      )}
                      {it.obs && (
                        <div className="text-[10px] italic text-amber-600 dark:text-amber-400 mt-0.5">
                          Obs: {it.obs}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={printKitchenOnLaunch}
                    onChange={(e) => setPrintKitchenOnLaunch(e.target.checked)}
                    className="rounded border-border"
                  />
                  <span>Imprimir comanda de cozinha ao lançar</span>
                </label>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleLaunchRound}
                  className="w-full h-10 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Lançando...' : 'Lançar na Mesa'}</span>
                </button>
              </div>
            )}

            {/* Consumo já lançado na mesa */}
            <div className="flex-1 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-muted-foreground">
                  Consumo na Mesa ({itensAtuais.length})
                </span>
                <span className="text-sm font-black text-foreground tabular-nums">
                  {formatCurrency(subtotalAtual)}
                </span>
              </div>

              {loadingConta ? (
                <div className="p-6 text-center text-xs text-muted-foreground animate-pulse">
                  Carregando consumo...
                </div>
              ) : itensAtuais.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground italic">
                  Nenhum item lançado nesta mesa ainda. Selecione itens ao lado.
                </div>
              ) : (
                <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden max-h-64 overflow-y-auto">
                  {itensAtuais.map((item) => (
                    <div key={item.codigo} className="p-2.5 text-xs flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-foreground">
                          {item.quantidade}x {item.nome}
                        </div>
                        {item.adicionais?.length > 0 && (
                          <div className="text-[10px] text-muted-foreground pl-2">
                            {item.adicionais.map((a, i) => (
                              <div key={i}>
                                + {a.quantidade}x {a.nome}{' '}
                                {a.valor > 0 ? `(${formatCurrency(a.valor * a.quantidade)})` : ''}
                              </div>
                            ))}
                          </div>
                        )}
                        {item.obs && (
                          <div className="text-[10px] italic text-amber-600 dark:text-amber-400">
                            Obs: {item.obs}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold tabular-nums">{formatCurrency(calcItemTotal(item))}</span>
                        {!isClosingMode && (
                          <button
                            type="button"
                            onClick={() => setItemToRemove(item)}
                            disabled={submitting}
                            title="Cancelar item lançado"
                            className="h-7 w-7 rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500 text-muted-foreground inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ações da Conta Aberta */}
            {pedidoAberto && !isClosingMode && (
              <div className="pt-2 border-t border-border space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenReceipt?.(pedidoAberto, {
                        mode: 'kitchen',
                        titleOverride: `Comanda Cozinha - ${mesa.nome}`,
                      })
                    }
                    className="h-9 px-3 rounded-xl border border-border hover:bg-muted text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <ChefHat className="w-3.5 h-3.5 text-amber-500" />
                    <span>Cozinha</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenReceipt?.(pedidoAberto, {
                        mode: 'conference',
                        titleOverride: `Conferência - ${mesa.nome}`,
                      })
                    }
                    className="h-9 px-3 rounded-xl border border-border hover:bg-muted text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5 text-primary" />
                    <span>Conferência</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsClosingMode(true)}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Fechar Conta ({formatCurrency(subtotalAtual)})</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(itemToRemove)}
        title="Cancelar item da mesa"
        description={
          itemToRemove
            ? `Deseja remover "${itemToRemove.quantidade}x ${itemToRemove.nome}" da conta desta mesa?`
            : ''
        }
        confirmText="Cancelar item"
        variant="danger"
        isLoading={submitting}
        onCancel={() => setItemToRemove(null)}
        onConfirm={handleConfirmRemoveExistingItem}
      />
    </div>
  );
}
