import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Store,
  Utensils,
  Bike,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Settings2,
  Printer,
  ChefHat,
  RefreshCw,
  Percent,
  ArrowRight,
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import ThermalReceiptModal from '@/components/admin/ThermalReceiptModal';
import PdvCatalog from '@/components/admin/pdv/PdvCatalog';
import CurrencyInput from '@/components/admin/pdv/CurrencyInput';
import DirectCheckoutModal from '@/components/admin/pdv/DirectCheckoutModal';
import ManageMesasModal from '@/components/admin/pdv/ManageMesasModal';
import MesaAccountModal from '@/components/admin/pdv/MesaAccountModal';
import { AdminCatalogService } from '@/services/adminCatalog';
import { AdminPdvService } from '@/services/adminPdv';
import { formatCurrency, ORIGEM_PEDIDO, STATUS_PEDIDO } from '@/services/adminOrders';

export default function AdminPdv() {
  const [activeTab, setActiveTab] = useState('direto'); // 'direto' | 'mesas'
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [mesas, setMesas] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Estado Lançamento Direto
  const [directMode, setDirectMode] = useState('BALCAO'); // 'BALCAO' | 'DELIVERY'
  const [cart, setCart] = useState([]);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [orderObs, setOrderObs] = useState('');
  const [discountType, setDiscountType] = useState('R$'); // 'R$' | '%'
  const [discountCash, setDiscountCash] = useState(0);
  const [discountPercentInput, setDiscountPercentInput] = useState('');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modais e Impressão
  const [lastOrder, setLastOrder] = useState(null);
  const [receiptModalState, setReceiptModalState] = useState({
    isOpen: false,
    pedido: null,
    mode: 'receipt',
    titleOverride: '',
    itensOverride: null,
  });
  const [isManageMesasOpen, setIsManageMesasOpen] = useState(false);
  const [selectedMesa, setSelectedMesa] = useState(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [cats, prods, mesasList] = await Promise.all([
        AdminCatalogService.getCategories(),
        AdminCatalogService.getProducts(),
        AdminPdvService.getMesas().catch(() => []),
      ]);
      setCategories(cats);
      setProducts(prods);
      setMesas(mesasList);
    } catch (err) {
      console.error('Erro ao carregar dados do PDV:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshMesas = useCallback(async () => {
    try {
      const mesasList = await AdminPdvService.getMesas();
      setMesas(mesasList);
    } catch (err) {
      console.error('Erro ao atualizar mesas:', err);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddToCart = (newItem) => {
    setCart((prev) => {
      const hasCustom = (newItem.adicionais?.length || 0) > 0 || Boolean(newItem.obs);
      if (!hasCustom) {
        const idx = prev.findIndex(
          (it) =>
            it.pro === newItem.pro &&
            it.nome === newItem.nome &&
            Number(it.valor) === Number(newItem.valor) &&
            (it.adicionais?.length || 0) === 0 &&
            !it.obs
        );
        if (idx >= 0) {
          return prev.map((it, i) =>
            i === idx ? { ...it, quantidade: it.quantidade + newItem.quantidade } : it
          );
        }
      }
      return [...prev, { ...newItem, _tempId: `${Date.now()}-${Math.random()}` }];
    });
  };

  const handleCartQty = (idx, delta) => {
    setCart((prev) =>
      prev
        .map((it, i) => (i === idx ? { ...it, quantidade: it.quantidade + delta } : it))
        .filter((it) => it.quantidade > 0)
    );
  };

  const handleRemoveCartItem = (idx) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  };

  const calcItemTotal = (item) => {
    const base = (Number(item.valor) || 0) * (Number(item.quantidade) || 1);
    const adis = (item.adicionais || []).reduce(
      (acc, a) => acc + (Number(a.valor) || 0) * (Number(a.quantidade) || 1),
      0
    );
    return base + adis;
  };

  const subtotalCart = cart.reduce((acc, it) => acc + calcItemTotal(it), 0);
  const numericPercent = Math.max(0, Math.min(100, parseFloat(String(discountPercentInput).replace(',', '.')) || 0));
  const discountValue =
    discountType === '%'
      ? Math.min(subtotalCart, Number(((subtotalCart * numericPercent) / 100).toFixed(2)))
      : Math.min(subtotalCart, Number((Number(discountCash) || 0).toFixed(2)));
  const totalCart = Math.max(0, Number((subtotalCart - discountValue).toFixed(2)));

  const openReceipt = (pedido, opts = {}) => {
    setReceiptModalState({
      isOpen: true,
      pedido,
      mode: opts.mode || 'receipt',
      titleOverride: opts.titleOverride || '',
      itensOverride: opts.itensOverride || null,
    });
  };

  const handleConfirmDirectCheckout = async ({ paymentState, deliveryPaidNow, printKitchen }) => {
    if (cart.length === 0) return;

    const isDelivery = directMode === 'DELIVERY';
    const numericDeliveryFee = isDelivery ? Math.max(0, Number(deliveryFee) || 0) : 0;
    const requiresPayNow = !isDelivery || deliveryPaidNow;

    setIsSubmitting(true);
    try {
      const pagamentosPayload = paymentState.pagamentos.map((p) => ({
        tipo_pgm: p.tipo_pgm,
        valor: requiresPayNow ? p.valor : paymentState.totalLiquido,
        troco: Number(p.tipo_pgm) === 0 ? (p.troco || p.valorRecebido || 0) : 0,
      }));

      const firstPay = pagamentosPayload[0] || { tipo_pgm: 0, valor: 0, troco: 0 };
      const tipoPgmFinal = pagamentosPayload.length > 1 ? 9 : firstPay.tipo_pgm;
      const trocoFinal = pagamentosPayload.reduce((acc, p) => acc + (Number(p.troco) || 0), 0);

      const payload = {
        codigo: 0,
        cli: 0,
        cli_nome: clientName.trim() || (isDelivery ? 'Cliente Delivery' : 'Cliente Balcão'),
        cpf_cnpj: clientPhone.trim(),
        end_entrega: isDelivery ? deliveryAddress.trim() : '',
        taxa_entrega: numericDeliveryFee,
        valor: Number(subtotalCart.toFixed(2)),
        desconto: discountValue,
        vlr_pago: requiresPayNow ? paymentState.totalLiquido : 0,
        troco: trocoFinal,
        tipo_pgm: tipoPgmFinal,
        obs: orderObs.trim(),
        estado: isDelivery ? String(STATUS_PEDIDO.EM_PREPARO) : String(STATUS_PEDIDO.ENTREGUE),
        origem: isDelivery ? ORIGEM_PEDIDO.PDV_DELIVERY : ORIGEM_PEDIDO.PDV_BALCAO,
        status_ficha: 'F',
        pago: requiresPayNow ? 'S' : 'N',
        mesa: 0,
        pagamentos: pagamentosPayload,
        itens: cart.map((it) => ({
          pro: it.pro,
          nome: it.nome,
          quantidade: it.quantidade,
          valor: it.valor,
          obs: it.obs || '',
          estado: 'A',
          adicionais: (it.adicionais || []).map((a) => ({
            codigo: a.codigo,
            nome: a.nome,
            quantidade: a.quantidade || 1,
            valor: a.valor,
          })),
        })),
      };

      const created = await AdminPdvService.criarPedidoDireto(payload);

      const orderSummary = {
        ...payload,
        ...(created || {}),
        codigo: created?.codigo || 0,
        itens: cart,
        pagamentos: created?.pagamentos || pagamentosPayload,
        data_iso: new Date().toISOString().slice(0, 10),
        hora_str: new Date().toLocaleTimeString('pt-BR'),
      };

      setLastOrder(orderSummary);
      setIsCheckoutOpen(false);

      // Limpa formulário para o próximo atendimento
      setCart([]);
      setClientName('');
      setClientPhone('');
      setDeliveryAddress('');
      setDeliveryFee(0);
      setOrderObs('');
      setDiscountCash(0);
      setDiscountPercentInput('');

      if (printKitchen) {
        openReceipt(orderSummary, { mode: 'kitchen' });
      }
    } catch (err) {
      toast.error(`Erro ao registrar lançamento: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const occupiedCount = mesas.filter((m) => m.estado === 'O').length;

  return (
    <AdminLayout onRefresh={loadData} isRefreshing={isLoading}>
      <div className="space-y-5">
        {/* Cabeçalho + Seletor de Modo (Lançamento Direto / Mesas) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              PDV — Frente de Caixa
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Lançamentos diretos (balcão/delivery) e controle de consumo em mesas
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-border bg-card p-1 shadow-sm self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('direto')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all ${
                activeTab === 'direto'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>Lançamento Direto</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('mesas');
                refreshMesas();
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all ${
                activeTab === 'mesas'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Utensils className="w-4 h-4" />
              <span>Mesas</span>
              {occupiedCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                    activeTab === 'mesas'
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {occupiedCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Banner de Sucesso do Último Lançamento */}
        {lastOrder && activeTab === 'direto' && (
          <div className="p-3.5 sm:p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-bold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                Lançamento #{lastOrder.codigo} registrado com sucesso! (
                {lastOrder.origem === ORIGEM_PEDIDO.PDV_DELIVERY
                  ? 'Enviado para Pedidos ao Vivo'
                  : 'Salvo no Histórico'}
                )
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openReceipt(lastOrder, { mode: 'kitchen' })}
                className="h-8 px-3 rounded-lg border border-emerald-500/40 bg-background/80 text-xs font-bold flex items-center gap-1.5 hover:bg-background"
              >
                <ChefHat className="w-3.5 h-3.5 text-amber-500" />
                <span>Cozinha</span>
              </button>
              <button
                type="button"
                onClick={() => openReceipt(lastOrder, { mode: 'receipt' })}
                className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-700"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Comprovante</span>
              </button>
            </div>
          </div>
        )}

        {/* ABA 1: LANÇAMENTO DIRETO (tela inicial limpa em etapas) */}
        {activeTab === 'direto' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Catálogo (Esquerda) */}
            <div className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm">
              {isLoading ? (
                <div className="p-12 text-center text-xs text-muted-foreground animate-pulse">
                  Carregando cardápio...
                </div>
              ) : (
                <PdvCatalog
                  categories={categories}
                  products={products}
                  onAddItem={handleAddToCart}
                />
              )}
            </div>

            {/* Comanda Lateral Enxuta (Direita — Etapa 1: Montagem do Pedido) */}
            <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm space-y-4 lg:sticky lg:top-24">
              {/* Toggle Balcão vs Delivery */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted/40 border border-border">
                <button
                  type="button"
                  onClick={() => setDirectMode('BALCAO')}
                  className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    directMode === 'BALCAO'
                      ? 'bg-background text-foreground shadow-sm border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Balcão / Retirada</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDirectMode('DELIVERY')}
                  className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    directMode === 'DELIVERY'
                      ? 'bg-background text-foreground shadow-sm border border-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5" />
                  <span>Delivery</span>
                </button>
              </div>

              {/* Identificação básica no Balcão (para Delivery fica na etapa 1 do modal) */}
              <div className="space-y-2.5">
                {directMode === 'BALCAO' && (
                  <input
                    type="text"
                    placeholder="Nome do cliente (opcional)"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                )}
                <input
                  type="text"
                  maxLength={100}
                  placeholder="Observação geral do pedido (opcional)"
                  value={orderObs}
                  onChange={(e) => setOrderObs(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              {/* Carrinho */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-muted-foreground">
                    Itens ({cart.length})
                  </span>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCart([])}
                      className="text-[11px] font-semibold text-rose-500 hover:underline"
                    >
                      Limpar
                    </button>
                  )}
                </div>

                {cart.length === 0 ? (
                  <div className="p-5 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground italic">
                    Clique nos produtos ao lado para montar o pedido.
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border max-h-60 overflow-y-auto">
                    {cart.map((item, idx) => (
                      <div key={item._tempId || idx} className="p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-foreground truncate flex-1">{item.nome}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCartQty(idx, -1)}
                              className="h-6 w-6 rounded border border-border hover:bg-muted inline-flex items-center justify-center"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-5 text-center font-bold tabular-nums">{item.quantidade}</span>
                            <button
                              type="button"
                              onClick={() => handleCartQty(idx, 1)}
                              className="h-6 w-6 rounded border border-border hover:bg-muted inline-flex items-center justify-center"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="font-bold tabular-nums w-16 text-right">
                            {formatCurrency(calcItemTotal(item))}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCartItem(idx)}
                            className="text-muted-foreground hover:text-rose-500 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {item.adicionais?.length > 0 && (
                          <div className="text-[10px] text-muted-foreground pl-2">
                            {item.adicionais.map((a, i) => (
                              <span key={i} className="mr-2">
                                + {a.nome} ({formatCurrency(a.valor)})
                              </span>
                            ))}
                          </div>
                        )}
                        {item.obs && (
                          <div className="text-[10px] italic text-amber-600 dark:text-amber-400">
                            Obs: {item.obs}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Desconto */}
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
                      max={subtotalCart}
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

              {/* Resumo Subtotal / Total */}
              <div className="p-3 rounded-xl border border-border bg-card space-y-1 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(subtotalCart)}</span>
                </div>
                {discountValue > 0 && (
                  <div className="flex justify-between text-rose-500 font-semibold">
                    <span>Desconto</span>
                    <span className="tabular-nums">-{formatCurrency(discountValue)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1.5 border-t border-border text-sm font-black">
                  <span>Total a Pagar</span>
                  <span className="text-base text-primary tabular-nums">{formatCurrency(totalCart)}</span>
                </div>
              </div>

              {/* Botão Prosseguir para Etapa seguinte (Modal) */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setIsCheckoutOpen(true)}
                className="w-full h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] disabled:opacity-50"
              >
                <span>
                  {directMode === 'DELIVERY' ? 'Prosseguir para Entrega' : 'Prosseguir para Pagamento'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ABA 2: MESAS */}
        {activeTab === 'mesas' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground">
                Clique em uma mesa para lançar pedidos ou fechar a conta.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={refreshMesas}
                  className="h-9 px-3 rounded-xl border border-border hover:bg-muted text-xs font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Atualizar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsManageMesasOpen(true)}
                  className="h-9 px-3.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Gerenciar Mesas</span>
                </button>
              </div>
            </div>

            {mesas.length === 0 ? (
              <div className="p-10 rounded-2xl border border-dashed border-border bg-card text-center space-y-3">
                <Utensils className="w-8 h-8 mx-auto text-muted-foreground/60" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-foreground">Nenhuma mesa cadastrada</p>
                  <p className="text-xs text-muted-foreground">
                    Cadastre suas mesas dinamicamente (ex: Mesa 01, Mesa 02, Varanda) para controlar pedidos no local.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsManageMesasOpen(true)}
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Cadastrar Primeira Mesa</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {mesas.map((mesa) => {
                  const isOccupied = mesa.estado === 'O';
                  return (
                    <button
                      key={mesa.codigo}
                      type="button"
                      onClick={() => setSelectedMesa(mesa)}
                      className={`p-4 rounded-2xl border text-left transition-all hover:shadow-md flex flex-col justify-between min-h-[126px] ${
                        isOccupied
                          ? 'border-amber-500/60 bg-amber-500/10 hover:bg-amber-500/15'
                          : 'border-border bg-card hover:border-emerald-500/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <span className="font-black text-sm sm:text-base text-foreground truncate">
                          {mesa.nome}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                            isOccupied
                              ? 'bg-amber-500 text-amber-950 border-amber-600/30'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          {isOccupied ? 'Ocupada' : 'Livre'}
                        </span>
                      </div>

                      {isOccupied ? (
                        <div className="space-y-0.5 pt-3">
                          <p className="text-[11px] text-muted-foreground truncate">
                            {mesa.cli_nome || `Conta #${mesa.pedido_codigo}`}
                          </p>
                          <p className="text-base font-black text-amber-700 dark:text-amber-300 tabular-nums">
                            {formatCurrency(mesa.valor)}
                          </p>
                          <p className="text-[10px] font-semibold text-muted-foreground">
                            {mesa.qtd_itens || 0} item(ns){mesa.hora_abertura ? ` • ${mesa.hora_abertura.slice(0, 5)}` : ''}
                          </p>
                        </div>
                      ) : (
                        <div className="pt-3 text-xs text-muted-foreground flex items-center gap-1">
                          <Plus className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Abrir mesa</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modais */}
      <DirectCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        directMode={directMode}
        cart={cart}
        subtotal={subtotalCart}
        discountValue={discountValue}
        clientName={clientName}
        setClientName={setClientName}
        clientPhone={clientPhone}
        setClientPhone={setClientPhone}
        deliveryAddress={deliveryAddress}
        setDeliveryAddress={setDeliveryAddress}
        deliveryFee={deliveryFee}
        setDeliveryFee={setDeliveryFee}
        orderObs={orderObs}
        setOrderObs={setOrderObs}
        isSubmitting={isSubmitting}
        onConfirm={handleConfirmDirectCheckout}
      />

      <ManageMesasModal
        isOpen={isManageMesasOpen}
        onClose={() => setIsManageMesasOpen(false)}
        mesas={mesas}
        onUpdated={refreshMesas}
      />

      <MesaAccountModal
        mesa={selectedMesa}
        isOpen={Boolean(selectedMesa)}
        onClose={() => setSelectedMesa(null)}
        categories={categories}
        products={products}
        onRefreshMesas={refreshMesas}
        onOpenReceipt={openReceipt}
      />

      <ThermalReceiptModal
        pedido={receiptModalState.pedido}
        isOpen={receiptModalState.isOpen}
        mode={receiptModalState.mode}
        titleOverride={receiptModalState.titleOverride}
        itensOverride={receiptModalState.itensOverride}
        onClose={() => setReceiptModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </AdminLayout>
  );
}
