import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Clock, 
  ChefHat, 
  Bike, 
  CheckCircle2, 
  Printer, 
  Send, 
  Eye, 
  AlertTriangle,
  ArrowRight,
  User,
  MapPin,
  CreditCard,
  BellRing
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import OrderDetailsModal from '@/components/admin/OrderDetailsModal';
import ThermalReceiptModal from '@/components/admin/ThermalReceiptModal';
import { useSoundAlert } from '@/hooks/useSoundAlert';
import { 
  AdminOrdersService, 
  STATUS_CONFIG, 
  STATUS_PEDIDO, 
  formatCurrency, 
  formatPaymentMethod 
} from '@/services/adminOrders';

export default function AdminPedidos() {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [motoboy, setMotoboy] = useState(null);

  // Modais
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);

  // Controle de novos pedidos & alarme sonoro
  const knownOrderIdsRef = useRef(new Set());
  const isInitialLoadRef = useRef(true);
  const [pendingAlertOrders, setPendingAlertOrders] = useState(new Set());

  const { isMuted, toggleMute, startAlarmLoop, stopAlarmLoop, playTone } = useSoundAlert();

  // Carrega dados do entregador padrão
  useEffect(() => {
    AdminOrdersService.fetchMotoboy(1).then((data) => {
      if (data) setMotoboy(data);
    });
  }, []);

  // Busca pedidos da API
  const loadOrders = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsRefreshing(true);

    try {
      const fetched = await AdminOrdersService.fetchOrders();
      setOrders(fetched);
      setLastUpdated(new Date());

      // Detecção de novos pedidos pendentes
      const currentIds = new Set(fetched.map((o) => o.codigo));
      const newOrders = fetched.filter(
        (o) => !knownOrderIdsRef.current.has(o.codigo) && o.normalizedStatus === STATUS_PEDIDO.PENDENTE
      );

      if (newOrders.length > 0 && !isInitialLoadRef.current) {
        // Toca alarme sonoro contínuo para novos pedidos
        startAlarmLoop();
        setPendingAlertOrders((prev) => {
          const next = new Set(prev);
          newOrders.forEach((o) => next.add(o.codigo));
          return next;
        });
      }

      knownOrderIdsRef.current = currentIds;
      if (isInitialLoadRef.current) {
        isInitialLoadRef.current = false;
      }
    } catch (err) {
      console.error('Erro ao buscar pedidos:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [startAlarmLoop]);

  // Polling periódico a cada 12 segundos
  useEffect(() => {
    loadOrders();
    const interval = setInterval(() => {
      loadOrders(true);
    }, 12000);

    return () => clearInterval(interval);
  }, [loadOrders]);

  // Parar alarme quando não houver mais novos pedidos pendentes
  const acknowledgeOrder = (orderId) => {
    setPendingAlertOrders((prev) => {
      const next = new Set(prev);
      next.delete(orderId);
      if (next.size === 0) {
        stopAlarmLoop();
      }
      return next;
    });
  };

  // Alterar status do pedido
  const handleUpdateStatus = async (order, nextStatus) => {
    acknowledgeOrder(order.codigo);

    try {
      await AdminOrdersService.updateStatus(order, nextStatus);

      // Se moveu para "Saiu para Entrega", envia mensagem para o motoboy
      if (nextStatus === STATUS_PEDIDO.SAIU_ENTREGA) {
        await AdminOrdersService.sendMotoboyNotification(order, motoboy?.telefone);
      }

      // Atualiza o estado local imediatamente
      setOrders((prev) =>
        prev.map((o) =>
          o.codigo === order.codigo ? { ...o, estado: String(nextStatus), normalizedStatus: nextStatus } : o
        )
      );

      if (selectedOrder?.codigo === order.codigo) {
        setSelectedOrder((prev) => ({
          ...prev,
          estado: String(nextStatus),
          normalizedStatus: nextStatus,
        }));
      }

      playTone();
    } catch (err) {
      alert(`Erro ao atualizar status: ${err.message}`);
    }
  };

  // Disparo manual para motoboy
  const handleNotifyMotoboy = async (order) => {
    try {
      await AdminOrdersService.sendMotoboyNotification(order, motoboy?.telefone);
    } catch (err) {
      alert(`Falha no envio para o motoboy: ${err.message}`);
    }
  };

  // Abrir comanda térmica
  const handleOpenReceipt = (order) => {
    setSelectedOrder(order);
    setIsReceiptOpen(true);
  };

  // Abrir detalhes
  const handleOpenDetails = (order) => {
    acknowledgeOrder(order.codigo);
    setSelectedOrder(order);
    setIsDetailsOpen(true);
  };

  // Filtra pedidos por coluna Kanban
  const pendentes = orders.filter((o) => o.normalizedStatus === STATUS_PEDIDO.PENDENTE);
  const emPreparo = orders.filter((o) => o.normalizedStatus === STATUS_PEDIDO.EM_PREPARO);
  const saiuEntrega = orders.filter((o) => o.normalizedStatus === STATUS_PEDIDO.SAIU_ENTREGA);
  const entregues = orders.filter((o) => o.normalizedStatus === STATUS_PEDIDO.ENTREGUE);

  const columns = [
    {
      id: STATUS_PEDIDO.PENDENTE,
      title: 'Pendentes',
      icon: Clock,
      color: 'amber',
      orders: pendentes,
      headerClass: 'border-amber-500/30 text-amber-500 bg-amber-500/10',
    },
    {
      id: STATUS_PEDIDO.EM_PREPARO,
      title: 'Em Preparo',
      icon: ChefHat,
      color: 'blue',
      orders: emPreparo,
      headerClass: 'border-blue-500/30 text-blue-500 bg-blue-500/10',
    },
    {
      id: STATUS_PEDIDO.SAIU_ENTREGA,
      title: 'Saiu para Entrega',
      icon: Bike,
      color: 'purple',
      orders: saiuEntrega,
      headerClass: 'border-purple-500/30 text-purple-500 bg-purple-500/10',
    },
    {
      id: STATUS_PEDIDO.ENTREGUE,
      title: 'Concluídos',
      icon: CheckCircle2,
      color: 'emerald',
      orders: entregues,
      headerClass: 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10',
    },
  ];

  return (
    <AdminLayout
      isMuted={isMuted}
      onToggleMute={toggleMute}
      onRefresh={() => loadOrders(false)}
      isRefreshing={isRefreshing}
      lastUpdated={lastUpdated}
    >
      {/* Barra de Notificação quando há pedidos chamando atenção */}
      {pendingAlertOrders.size > 0 && (
        <div className="mb-6 p-4 rounded-xl bg-amber-500 text-amber-950 flex items-center justify-between shadow-lg animate-bounce">
          <div className="flex items-center gap-3 font-bold text-sm">
            <BellRing className="w-5 h-5 animate-spin" />
            <span>
              Atenção! Você possui {pendingAlertOrders.size} novo(s) pedido(s) pendente(s) aguardando confirmação!
            </span>
          </div>
          <button
            onClick={stopAlarmLoop}
            className="px-3 py-1 bg-amber-950 text-white rounded-lg text-xs font-semibold hover:bg-black transition-colors"
          >
            Silenciar Campainha
          </button>
        </div>
      )}

      {/* Grid Kanban */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6 items-start">
        {columns.map((col) => (
          <div
            key={col.id}
            className="rounded-2xl border border-border bg-card/50 flex flex-col max-h-[calc(100vh-12rem)] overflow-hidden"
          >
            {/* Header da Coluna */}
            <div className={`p-4 border-b flex items-center justify-between ${col.headerClass}`}>
              <div className="flex items-center gap-2 font-bold text-sm">
                <col.icon className="w-4 h-4" />
                <span>{col.title}</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-background/80 shadow-sm">
                {col.orders.length}
              </span>
            </div>

            {/* Lista de Cards com Scroll */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {isLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground animate-pulse">
                  Carregando pedidos...
                </div>
              ) : col.orders.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground italic border border-dashed border-border rounded-xl">
                  Nenhum pedido nesta etapa
                </div>
              ) : (
                col.orders.map((order) => {
                  const isNewAlert = pendingAlertOrders.has(order.codigo);
                  const valorTotal = (Number(order.valor) || 0) + (Number(order.taxa_entrega) || 0);

                  return (
                    <div
                      key={order.codigo}
                      className={`group rounded-xl border p-4 bg-card shadow-sm hover:shadow-md transition-all space-y-3 relative overflow-hidden ${
                        isNewAlert 
                          ? 'border-amber-500 ring-2 ring-amber-500/50 bg-amber-500/5 animate-pulse' 
                          : 'border-border'
                      }`}
                    >
                      {/* Topo do Card */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-foreground">
                              #{order.codigo}
                            </span>
                            {isNewAlert && (
                              <span className="px-1.5 py-0.2 bg-amber-500 text-amber-950 font-black text-[9px] rounded uppercase animate-bounce">
                                Novo!
                              </span>
                            )}
                          </div>
                          <p className="font-bold text-xs text-muted-foreground truncate max-w-[170px] mt-0.5">
                            {order.cli_nome || 'Cliente Balcão'}
                          </p>
                        </div>
                        <span className="font-black text-sm text-primary">
                          {formatCurrency(valorTotal)}
                        </span>
                      </div>

                      {/* Resumo de itens */}
                      <div className="text-xs text-muted-foreground bg-muted/30 p-2 rounded-lg space-y-1">
                        {order.itens && order.itens.length > 0 ? (
                          order.itens.slice(0, 2).map((item, iIdx) => (
                            <div key={iIdx} className="truncate">
                              <span className="font-bold text-foreground">{item.quantidade}x</span> {item.nome}
                            </div>
                          ))
                        ) : (
                          <span className="italic">Itens no balcão</span>
                        )}
                        {order.itens?.length > 2 && (
                          <div className="text-[10px] text-primary font-semibold">
                            + {order.itens.length - 2} outro(s) item(ns)...
                          </div>
                        )}
                      </div>

                      {/* Endereço resumido e pagamento */}
                      <div className="space-y-1 text-[11px] text-muted-foreground">
                        {order.end_entrega && (
                          <div className="flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">{order.end_entrega}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-1">
                          <span className="flex items-center gap-1">
                            <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>{formatPaymentMethod(order.tipo_pgm)}</span>
                          </span>
                          {Number(order.troco) > 0 && (
                            <span className="text-amber-500 font-bold">
                              Troco p/ {formatCurrency(order.troco)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Ações do Card */}
                      <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleOpenDetails(order)}
                            title="Ver Detalhes do Pedido"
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
                          {order.normalizedStatus === STATUS_PEDIDO.EM_PREPARO && (
                            <button
                              onClick={() => handleNotifyMotoboy(order)}
                              title="Avisar Motoboy no WhatsApp"
                              className="p-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Botão de Próxima Ação */}
                        {STATUS_CONFIG[order.normalizedStatus]?.nextAction && (
                          <button
                            onClick={() => handleUpdateStatus(order, STATUS_CONFIG[order.normalizedStatus].nextStatus)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1 shadow-sm transition-all active:scale-95"
                          >
                            <span>{STATUS_CONFIG[order.normalizedStatus].nextAction}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Modal de Detalhes Completos */}
      <OrderDetailsModal
        pedido={selectedOrder}
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        onUpdateStatus={handleUpdateStatus}
        onOpenReceipt={handleOpenReceipt}
        onNotifyMotoboy={handleNotifyMotoboy}
      />

      {/* Modal de Impressão Térmica 80mm */}
      <ThermalReceiptModal
        pedido={selectedOrder}
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
      />
    </AdminLayout>
  );
}
