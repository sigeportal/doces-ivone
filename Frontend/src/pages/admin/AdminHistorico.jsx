import React, { useState, useEffect, useMemo } from 'react';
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
  RefreshCw 
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import OrderDetailsModal from '@/components/admin/OrderDetailsModal';
import ThermalReceiptModal from '@/components/admin/ThermalReceiptModal';
import { 
  AdminOrdersService, 
  STATUS_CONFIG, 
  STATUS_PEDIDO, 
  formatCurrency, 
  formatPaymentMethod 
} from '@/services/adminOrders';

export default function AdminHistorico() {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modais
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);

  const loadHistory = async () => {
    setIsLoading(true);
    try {
      const fetched = await AdminOrdersService.fetchOrders();
      setOrders(fetched);
    } catch (err) {
      console.error('Erro ao carregar histórico:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  // Filtros aplicados
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesSearch =
        String(order.codigo).includes(searchTerm.trim()) ||
        (order.cli_nome && order.cli_nome.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (order.end_entrega && order.end_entrega.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchesStatus =
        statusFilter === 'ALL' || String(order.normalizedStatus) === String(statusFilter);

      return matchesSearch && matchesStatus;
    });
  }, [orders, searchTerm, statusFilter]);

  // Estatísticas calculadas
  const stats = useMemo(() => {
    const totalCount = orders.length;
    const totalRevenue = orders.reduce((acc, o) => {
      const val = (Number(o.valor) || 0) + (Number(o.taxa_entrega) || 0);
      return acc + val;
    }, 0);
    const avgTicket = totalCount > 0 ? totalRevenue / totalCount : 0;
    const deliveredCount = orders.filter((o) => o.normalizedStatus === STATUS_PEDIDO.ENTREGUE).length;

    return { totalCount, totalRevenue, avgTicket, deliveredCount };
  }, [orders]);

  const handleOpenDetails = (order) => {
    setSelectedOrder(order);
    setIsDetailsOpen(true);
  };

  const handleOpenReceipt = (order) => {
    setSelectedOrder(order);
    setIsReceiptOpen(true);
  };

  return (
    <AdminLayout onRefresh={loadHistory} isRefreshing={isLoading}>
      <div className="space-y-6">
        {/* Cabeçalho da Página */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-foreground">
              Histórico de Pedidos
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Consulte e audite todas as vendas realizadas pelo delivery
            </p>
          </div>
          <button
            onClick={loadHistory}
            disabled={isLoading}
            className="self-start sm:self-auto px-4 py-2 rounded-xl text-xs font-bold border border-border hover:bg-muted flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-primary' : ''}`} />
            <span>Atualizar Lista</span>
          </button>
        </div>

        {/* Cards de Métricas */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Total de Pedidos</span>
              <ShoppingBag className="w-4 h-4 text-primary" />
            </div>
            <p className="text-2xl font-black text-foreground">{stats.totalCount}</p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Faturamento Total</span>
              <DollarSign className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {formatCurrency(stats.totalRevenue)}
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Ticket Médio</span>
              <TrendingUp className="w-4 h-4 text-blue-500" />
            </div>
            <p className="text-2xl font-black text-foreground">
              {formatCurrency(stats.avgTicket)}
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-card shadow-sm space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Entregas Concluídas</span>
              <CheckCircle2 className="w-4 h-4 text-purple-500" />
            </div>
            <p className="text-2xl font-black text-foreground">{stats.deliveredCount}</p>
          </div>
        </div>

        {/* Filtros e Busca */}
        <div className="p-4 rounded-2xl border border-border bg-card shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Buscar por cliente, endereço ou #ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full md:w-auto px-3 py-2 rounded-xl border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="ALL">Todos os Status</option>
              <option value="0">Pendente</option>
              <option value="1">Em Preparo</option>
              <option value="2">Saiu para Entrega</option>
              <option value="3">Entregue</option>
            </select>
          </div>
        </div>

        {/* Tabela de Pedidos */}
        <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Pedido</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Endereço</th>
                  <th className="py-3 px-4">Pgto</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-muted-foreground animate-pulse">
                      Carregando dados do histórico...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-muted-foreground italic">
                      Nenhum pedido encontrado para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const statusCfg = STATUS_CONFIG[order.normalizedStatus] || STATUS_CONFIG[0];
                    const valorTotal = (Number(order.valor) || 0) + (Number(order.taxa_entrega) || 0);

                    return (
                      <tr key={order.codigo} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3.5 px-4 font-black text-foreground">
                          #{order.codigo}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-foreground">
                          {order.cli_nome || 'Cliente Balcão'}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground max-w-[200px] truncate">
                          {order.end_entrega || 'Retirada no Local'}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-muted-foreground">
                          {formatPaymentMethod(order.tipo_pgm)}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-foreground">
                          {formatCurrency(valorTotal)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border inline-block ${statusCfg.badgeClass}`}
                          >
                            {statusCfg.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenDetails(order)}
                              title="Ver Detalhes"
                              className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenReceipt(order)}
                              title="Imprimir Comanda 80mm"
                              className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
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
        onUpdateStatus={() => {}}
        onOpenReceipt={handleOpenReceipt}
        onNotifyMotoboy={() => {}}
      />

      <ThermalReceiptModal
        pedido={selectedOrder}
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
      />
    </AdminLayout>
  );
}
