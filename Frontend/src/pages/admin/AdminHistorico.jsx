import { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {
  Search,
  Filter,
  Calendar,
  Printer,
  Eye,
  DollarSign,
  ShoppingBag,
  TrendingUp,
  CheckCircle2,
  RefreshCw,
  Ban,
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import OrderDetailsModal from '@/components/admin/OrderDetailsModal';
import ThermalReceiptModal from '@/components/admin/ThermalReceiptModal';
import {
  AdminOrdersService,
  STATUS_CONFIG,
  STATUS_PEDIDO,
  ORIGEM_CONFIG,
  formatCurrency,
  formatOrderPayments,
  formatOrderDateDisplay,
  getOrderNetTotal,
  getOriginLabel,
  extractOrderDateKey,
} from '@/services/adminOrders';

function toLocalDateInput(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function AdminHistorico() {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [originFilter, setOriginFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [motoboy, setMotoboy] = useState(null);

  // Modais
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [receiptMode, setReceiptMode] = useState('receipt');
  const [orderToCancel, setOrderToCancel] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    try {
      const fetched = await AdminOrdersService.fetchOrders({
        data_inicio: startDate || undefined,
        data_fim: endDate || undefined,
        origem: originFilter !== 'ALL' ? originFilter : undefined,
      });
      setOrders(fetched);
    } catch (err) {
      console.error('Erro ao carregar histórico:', err);
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate, originFilter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    AdminOrdersService.fetchMotoboy(1).then((data) => {
      if (data) setMotoboy(data);
    });
  }, []);

  const applyDatePreset = (preset) => {
    const today = new Date();
    const todayStr = toLocalDateInput(today);
    if (preset === 'TODAY') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === '7DAYS') {
      const d = new Date(today);
      d.setDate(d.getDate() - 6);
      setStartDate(toLocalDateInput(d));
      setEndDate(todayStr);
    } else if (preset === 'MONTH') {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(toLocalDateInput(first));
      setEndDate(todayStr);
    } else {
      setStartDate('');
      setEndDate('');
    }
  };

  // Filtros aplicados localmente (garantindo consistência imediata)
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        String(order.codigo).includes(q) ||
        (order.cli_nome && order.cli_nome.toLowerCase().includes(q)) ||
        (order.end_entrega && order.end_entrega.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === 'ALL' || String(order.normalizedStatus) === String(statusFilter);

      const matchesOrigin =
        originFilter === 'ALL' || order.normalizedOrigem === originFilter;

      const orderDateKey = order.dateKey || extractOrderDateKey(order);
      const matchesStart = !startDate || (orderDateKey && orderDateKey >= startDate);
      const matchesEnd = !endDate || (orderDateKey && orderDateKey <= endDate);

      return matchesSearch && matchesStatus && matchesOrigin && matchesStart && matchesEnd;
    });
  }, [orders, searchTerm, statusFilter, originFilter, startDate, endDate]);

  // Estatísticas calculadas sobre os pedidos filtrados (excluindo cancelados do faturamento)
  const stats = useMemo(() => {
    const validOrders = filteredOrders.filter(
      (o) => o.normalizedStatus !== STATUS_PEDIDO.CANCELADO
    );
    const cancelledCount = filteredOrders.length - validOrders.length;
    const totalCount = validOrders.length;
    const totalRevenue = validOrders.reduce((acc, o) => acc + getOrderNetTotal(o), 0);
    const avgTicket = totalCount > 0 ? totalRevenue / totalCount : 0;
    const completedCount = validOrders.filter(
      (o) => o.normalizedStatus === STATUS_PEDIDO.ENTREGUE
    ).length;

    return { totalCount, cancelledCount, totalRevenue, avgTicket, completedCount };
  }, [filteredOrders]);

  const handleOpenDetails = (order) => {
    setSelectedOrder(order);
    setIsDetailsOpen(true);
  };

  const handleOpenReceipt = (order, mode = 'receipt') => {
    setSelectedOrder(order);
    setReceiptMode(typeof mode === 'string' ? mode : 'receipt');
    setIsReceiptOpen(true);
  };

  const handleUpdateStatus = async (order, nextStatus) => {
    try {
      await AdminOrdersService.updateStatus(order, nextStatus);
      setOrders((prev) =>
        prev.map((o) =>
          o.codigo === order.codigo
            ? { ...o, estado: String(nextStatus), normalizedStatus: nextStatus }
            : o
        )
      );
      if (selectedOrder?.codigo === order.codigo) {
        setSelectedOrder((prev) => ({
          ...prev,
          estado: String(nextStatus),
          normalizedStatus: nextStatus,
        }));
      }
    } catch (err) {
      toast.error(`Erro ao atualizar status: ${err.message}`);
    }
  };

  const handleRequestCancelOrder = (order) => {
    if (order.normalizedStatus === STATUS_PEDIDO.CANCELADO) return;
    setOrderToCancel(order);
  };

  const handleConfirmCancelOrder = async () => {
    if (!orderToCancel) return;
    setIsCancelling(true);
    try {
      await AdminOrdersService.cancelOrder(orderToCancel.codigo);
      setOrders((prev) =>
        prev.map((o) =>
          o.codigo === orderToCancel.codigo
            ? { ...o, estado: '4', status_ficha: 'E', normalizedStatus: STATUS_PEDIDO.CANCELADO }
            : o
        )
      );
      if (selectedOrder?.codigo === orderToCancel.codigo) {
        setSelectedOrder((prev) => ({
          ...prev,
          estado: '4',
          status_ficha: 'E',
          normalizedStatus: STATUS_PEDIDO.CANCELADO,
        }));
      }
      toast.success(`Pedido #${orderToCancel.codigo} cancelado.`);
      setOrderToCancel(null);
    } catch (err) {
      toast.error(`Erro ao cancelar pedido: ${err.message}`);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleNotifyMotoboy = async (order) => {
    try {
      await AdminOrdersService.sendMotoboyNotification(order, motoboy?.telefone);
    } catch (err) {
      toast.error(`Falha no envio para o motoboy: ${err.message}`);
    }
  };

  return (
    <AdminLayout onRefresh={loadHistory} isRefreshing={isLoading}>
      <div className="space-y-5 sm:space-y-6">
        {/* Cabeçalho da Página */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              Histórico de Pedidos &amp; Vendas
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Consulte vendas do delivery, balcão e mesas fechadas por período
            </p>
          </div>
          <button
            type="button"
            onClick={loadHistory}
            disabled={isLoading}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold border border-border hover:bg-muted flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-primary' : ''}`} />
            <span>Atualizar Lista</span>
          </button>
        </div>

        {/* Cards de Métricas */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span className="text-xs font-semibold truncate">Pedidos Válidos</span>
              <ShoppingBag className="w-4 h-4 text-primary shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-foreground tabular-nums">{stats.totalCount}</p>
            {stats.cancelledCount > 0 && (
              <p className="text-[10px] text-rose-500 font-semibold">
                + {stats.cancelledCount} cancelado(s)
              </p>
            )}
          </div>

          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span className="text-xs font-semibold truncate">Faturamento Líquido</span>
              <DollarSign className="w-4 h-4 text-emerald-500 shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums truncate">
              {formatCurrency(stats.totalRevenue)}
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span className="text-xs font-semibold truncate">Ticket Médio</span>
              <TrendingUp className="w-4 h-4 text-blue-500 shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-foreground tabular-nums truncate">
              {formatCurrency(stats.avgTicket)}
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span className="text-xs font-semibold truncate">Concluídos / Entregues</span>
              <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-foreground tabular-nums">{stats.completedCount}</p>
          </div>
        </div>

        {/* Filtros de Data, Origem, Status e Busca */}
        <div className="p-3.5 sm:p-4 rounded-2xl border border-border bg-card shadow-sm space-y-3">
          {/* Linha 1: Datas e Atalhos */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-border/60">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5 mr-1">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                Período:
              </span>
              <input
                type="date"
                aria-label="Data inicial"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-border bg-background text-xs font-semibold"
              />
              <span className="text-xs text-muted-foreground font-bold">até</span>
              <input
                type="date"
                aria-label="Data final"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-border bg-background text-xs font-semibold"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyDatePreset('TODAY')}
                className="px-2.5 py-1.5 rounded-lg border border-border hover:bg-muted text-[11px] font-bold"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('7DAYS')}
                className="px-2.5 py-1.5 rounded-lg border border-border hover:bg-muted text-[11px] font-bold"
              >
                7 dias
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('MONTH')}
                className="px-2.5 py-1.5 rounded-lg border border-border hover:bg-muted text-[11px] font-bold"
              >
                Este mês
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('ALL')}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                  !startDate && !endDate
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'border-border hover:bg-muted'
                }`}
              >
                Todos
              </button>
            </div>
          </div>

          {/* Linha 2: Busca, Origem e Status */}
          <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
            <div className="relative w-full md:flex-1 md:max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Buscar por cliente, endereço ou #ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-10 pl-9 pr-4 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              <select
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value)}
                aria-label="Filtrar por origem"
                className="flex-1 md:w-44 h-10 px-3 rounded-xl border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="ALL">Todas as Origens</option>
                <option value="SITE">Delivery Site</option>
                <option value="PDV_DELIVERY">PDV Delivery</option>
                <option value="PDV_BALCAO">Balcão / Retirada</option>
                <option value="PDV_MESA">Mesa</option>
              </select>

              <div className="flex items-center gap-2 flex-1 md:w-44">
                <Filter className="w-4 h-4 text-muted-foreground shrink-0 hidden sm:block" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filtrar por status"
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="ALL">Todos os Status</option>
                  <option value="0">Pendente</option>
                  <option value="1">Em Preparo</option>
                  <option value="2">Saiu para Entrega</option>
                  <option value="3">Entregue / Concluído</option>
                  <option value="4">Cancelado</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Lista de Pedidos em Cards no Mobile (< 768px) */}
        <div className="md:hidden space-y-3">
          {isLoading ? (
            <div className="p-8 rounded-2xl border border-border bg-card text-center text-xs text-muted-foreground animate-pulse">
              Carregando dados do histórico...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-border bg-card text-center text-xs text-muted-foreground italic">
              Nenhum pedido encontrado para os filtros selecionados.
            </div>
          ) : (
            filteredOrders.map((order) => {
              const statusCfg = STATUS_CONFIG[order.normalizedStatus] || STATUS_CONFIG[0];
              const origemCfg = ORIGEM_CONFIG[order.normalizedOrigem] || ORIGEM_CONFIG.SITE;
              const valorTotal = getOrderNetTotal(order);
              const isCancelled = order.normalizedStatus === STATUS_PEDIDO.CANCELADO;

              return (
                <div
                  key={order.codigo}
                  className={`p-4 rounded-2xl border bg-card shadow-sm space-y-3 ${
                    isCancelled ? 'border-rose-500/30 opacity-75' : 'border-border'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-sm text-foreground">#{order.codigo}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${origemCfg.badgeClass}`}>
                          {getOriginLabel(order)}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${statusCfg.badgeClass}`}>
                          {statusCfg.label}
                        </span>
                      </div>
                      <p className="font-semibold text-xs text-foreground truncate mt-1">
                        {order.cli_nome || 'Cliente Balcão'}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatOrderDateDisplay(order)} {order.hora_str ? `• ${order.hora_str.slice(0, 5)}` : ''}
                      </p>
                    </div>
                    <span className={`font-black text-sm shrink-0 tabular-nums ${isCancelled ? 'line-through text-muted-foreground' : 'text-primary'}`}>
                      {formatCurrency(valorTotal)}
                    </span>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1">
                    {order.end_entrega && <p className="truncate">{order.end_entrega}</p>}
                    <p className="text-[11px]">
                      Pagamento: <strong className="text-foreground">{formatOrderPayments(order)}</strong>
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-border/60 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenDetails(order)}
                      className="flex-1 h-9 px-3 rounded-xl border border-border hover:bg-muted text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Detalhes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenReceipt(order, 'receipt')}
                      className="flex-1 h-9 px-3 rounded-xl border border-border hover:bg-muted text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5 text-primary" />
                      <span>Comanda</span>
                    </button>
                    {!isCancelled && (
                      <button
                        type="button"
                        onClick={() => handleRequestCancelOrder(order)}
                        aria-label={`Cancelar pedido ${order.codigo}`}
                        className="h-9 w-9 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center shrink-0"
                      >
                        <Ban className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tabela de Pedidos no Tablet/Desktop (>= 768px) */}
        <div className="hidden md:block rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Pedido</th>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Origem</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Pgto</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr>
                    <td colSpan="8" className="py-12 text-center text-muted-foreground animate-pulse">
                      Carregando dados do histórico...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="py-12 text-center text-muted-foreground italic">
                      Nenhum pedido encontrado para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const statusCfg = STATUS_CONFIG[order.normalizedStatus] || STATUS_CONFIG[0];
                    const origemCfg = ORIGEM_CONFIG[order.normalizedOrigem] || ORIGEM_CONFIG.SITE;
                    const valorTotal = getOrderNetTotal(order);
                    const desconto = Number(order.desconto) || 0;
                    const isCancelled = order.normalizedStatus === STATUS_PEDIDO.CANCELADO;

                    return (
                      <tr key={order.codigo} className={`hover:bg-muted/20 transition-colors ${isCancelled ? 'opacity-65' : ''}`}>
                        <td className="py-3.5 px-4 font-black text-foreground whitespace-nowrap">
                          #{order.codigo}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap tabular-nums">
                          {formatOrderDateDisplay(order)}
                          {order.hora_str ? ` ${order.hora_str.slice(0, 5)}` : ''}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-block ${origemCfg.badgeClass}`}>
                            {getOriginLabel(order)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-foreground max-w-[190px] truncate">
                          {order.cli_nome || 'Cliente Balcão'}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-muted-foreground max-w-[180px] truncate">
                          {formatOrderPayments(order)}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-foreground whitespace-nowrap tabular-nums">
                          <span className={isCancelled ? 'line-through text-muted-foreground' : ''}>
                            {formatCurrency(valorTotal)}
                          </span>
                          {desconto > 0 && (
                            <span className="block text-[10px] text-rose-500 font-semibold">
                              Desc. {formatCurrency(desconto)}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border inline-block ${statusCfg.badgeClass}`}
                          >
                            {statusCfg.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenDetails(order)}
                              title="Ver Detalhes"
                              aria-label={`Ver detalhes do pedido ${order.codigo}`}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReceipt(order, 'receipt')}
                              title="Imprimir Comanda 80mm"
                              aria-label={`Imprimir comanda do pedido ${order.codigo}`}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {!isCancelled && (
                              <button
                                type="button"
                                onClick={() => handleRequestCancelOrder(order)}
                                title="Cancelar Pedido"
                                aria-label={`Cancelar pedido ${order.codigo}`}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-rose-500 transition-colors"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modais */}
      <OrderDetailsModal
        pedido={selectedOrder}
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        onUpdateStatus={handleUpdateStatus}
        onOpenReceipt={handleOpenReceipt}
        onNotifyMotoboy={handleNotifyMotoboy}
        onCancelOrder={handleRequestCancelOrder}
      />

      <ThermalReceiptModal
        pedido={selectedOrder}
        isOpen={isReceiptOpen}
        mode={receiptMode}
        onClose={() => setIsReceiptOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(orderToCancel)}
        title={orderToCancel ? `Cancelar pedido #${orderToCancel.codigo}` : ''}
        description="O pedido será marcado como cancelado e não entrará no faturamento."
        confirmText="Cancelar pedido"
        variant="danger"
        isLoading={isCancelling}
        onCancel={() => setOrderToCancel(null)}
        onConfirm={handleConfirmCancelOrder}
      />
    </AdminLayout>
  );
}
