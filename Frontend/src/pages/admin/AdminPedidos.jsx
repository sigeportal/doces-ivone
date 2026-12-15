import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { 
  Clock, 
  ChefHat, 
  Bike, 
  CheckCircle2, 
  Printer, 
  Send, 
  Eye, 
  EyeOff,
  ArrowRight,
  MapPin,
  CreditCard,
  BellRing,
  Search,
  X,
  LayoutList,
  LayoutGrid,
  History,
  ChevronDown,
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import OrderDetailsModal from '@/components/admin/OrderDetailsModal';
import ThermalReceiptModal from '@/components/admin/ThermalReceiptModal';
import { useSoundAlert } from '@/hooks/useSoundAlert';
import { 
  AdminOrdersService, 
  STATUS_CONFIG, 
  STATUS_PEDIDO, 
  ORIGEM_PEDIDO,
  formatCurrency, 
  formatOrderPayments,
  formatOrderDateDisplay,
  extractOrderDateKey,
  getOrderNetTotal,
  isOrderPaid,
} from '@/services/adminOrders';

function toLocalDateKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOrderTimestampMs(order) {
  const dateKey = order.dateKey || extractOrderDateKey(order);
  if (dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    let hours = 0;
    let minutes = 0;
    let seconds = 0;

    const horaStr = String(order.hora_str || '').trim();
    const match = horaStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
      hours = Number(match[1]) || 0;
      minutes = Number(match[2]) || 0;
      seconds = Number(match[3]) || 0;
    } else if (typeof order.hora === 'number' && order.hora > 0) {
      const fraction = order.hora % 1;
      const totalSeconds = Math.round(fraction * 86400);
      hours = Math.floor(totalSeconds / 3600) % 24;
      minutes = Math.floor((totalSeconds % 3600) / 60);
      seconds = totalSeconds % 60;
    }

    const dt = new Date(y, m - 1, d, hours, minutes, seconds);
    if (!Number.isNaN(dt.getTime())) {
      return dt.getTime();
    }
  }

  const parsed = Date.parse(order.data || '');
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getOrderElapsedInfo(order, nowMs) {
  const orderDateKey = order.dateKey || extractOrderDateKey(order);
  const todayKey = toLocalDateKey(new Date(nowMs));
  const isPastDay = Boolean(orderDateKey && orderDateKey < todayKey);
  const ts = getOrderTimestampMs(order);

  if (ts <= 0) {
    return {
      label: String(order.hora_str || '').slice(0, 5),
      diffMinutes: 0,
      isPastDay,
    };
  }

  const diffMinutes = Math.floor((nowMs - ts) / 60000);
  if (diffMinutes < 0) {
    return {
      label: String(order.hora_str || '').slice(0, 5),
      diffMinutes: 0,
      isPastDay,
    };
  }

  if (diffMinutes < 1) {
    return { label: 'agora', diffMinutes, isPastDay };
  }
  if (diffMinutes < 60) {
    return { label: `há ${diffMinutes} min`, diffMinutes, isPastDay };
  }
  if (diffMinutes < 1440) {
    const h = Math.floor(diffMinutes / 60);
    const m = diffMinutes % 60;
    return {
      label: m > 0 ? `há ${h}h ${m}m` : `há ${h}h`,
      diffMinutes,
      isPastDay,
    };
  }

  return {
    label: formatOrderDateDisplay(order) || String(order.hora_str || '').slice(0, 5),
    diffMinutes,
    isPastDay,
  };
}

function readStoredBool(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

export default function AdminPedidos() {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [motoboy, setMotoboy] = useState(null);

  // Modais e filtro mobile do Kanban
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [receiptMode, setReceiptMode] = useState('receipt');
  const [mobileColumnFilter, setMobileColumnFilter] = useState('ALL');

  // Organização, filtros e visualização do Kanban
  const [periodFilter, setPeriodFilter] = useState('TODAY'); // 'TODAY' | '7DAYS' | 'ALL'
  const [searchTerm, setSearchTerm] = useState('');
  const [originFilter, setOriginFilter] = useState('ALL');
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [showCompleted, setShowCompleted] = useState(() =>
    readStoredBool('admin_kanban_show_completed', true)
  );
  const [compactCards, setCompactCards] = useState(() =>
    readStoredBool('admin_kanban_compact', false)
  );
  const [completedLimit, setCompletedLimit] = useState(8);
  const [nowMs, setNowMs] = useState(() => Date.now());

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

  // Busca pedidos da API filtrando no servidor conforme período do Kanban
  const loadOrders = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsRefreshing(true);

    try {
      const serverFilters = {
        apenas_delivery: true,
        limit: 0,
      };
      if (periodFilter === 'TODAY') {
        serverFilters.data_inicio = toLocalDateKey(new Date());
        serverFilters.incluir_em_aberto = true;
      } else if (periodFilter === '7DAYS') {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        serverFilters.data_inicio = toLocalDateKey(d);
        serverFilters.incluir_em_aberto = true;
      }

      const fetched = await AdminOrdersService.fetchOrders(serverFilters);
      // Kanban exibe apenas pedidos de Delivery (Site e PDV Delivery) não cancelados
      const deliveryOrders = fetched.filter(
        (o) =>
          (o.normalizedOrigem === ORIGEM_PEDIDO.SITE ||
            o.normalizedOrigem === ORIGEM_PEDIDO.PDV_DELIVERY) &&
          o.normalizedStatus !== STATUS_PEDIDO.CANCELADO
      );
      setOrders(deliveryOrders);
      setLastUpdated(new Date());

      // Detecção de novos pedidos pendentes
      const currentIds = new Set(deliveryOrders.map((o) => o.codigo));
      const newOrders = deliveryOrders.filter(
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
  }, [periodFilter, startAlarmLoop]);

  // Polling periódico a cada 12 segundos
  useEffect(() => {
    loadOrders();
    const interval = setInterval(() => {
      loadOrders(true);
    }, 12000);

    return () => clearInterval(interval);
  }, [loadOrders]);

  // Atualiza referência de tempo decorrido a cada 30 segundos
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Persiste preferências de visualização
  useEffect(() => {
    try {
      localStorage.setItem('admin_kanban_show_completed', String(showCompleted));
    } catch {
      // ignore storage errors
    }
    if (!showCompleted && mobileColumnFilter === STATUS_PEDIDO.ENTREGUE) {
      setMobileColumnFilter('ALL');
    }
  }, [showCompleted, mobileColumnFilter]);

  useEffect(() => {
    try {
      localStorage.setItem('admin_kanban_compact', String(compactCards));
    } catch {
      // ignore storage errors
    }
  }, [compactCards]);

  // Reseta limite da coluna Concluídos ao alterar filtros
  useEffect(() => {
    setCompletedLimit(8);
  }, [periodFilter, searchTerm, originFilter, onlyUnpaid]);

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
      toast.error(`Erro ao atualizar status: ${err.message}`);
    }
  };

  // Disparo manual para motoboy
  const handleNotifyMotoboy = async (order) => {
    try {
      await AdminOrdersService.sendMotoboyNotification(order, motoboy?.telefone);
    } catch (err) {
      toast.error(`Falha no envio para o motoboy: ${err.message}`);
    }
  };

  // Abrir comanda térmica
  const handleOpenReceipt = (order, mode = 'receipt') => {
    setSelectedOrder(order);
    setReceiptMode(typeof mode === 'string' ? mode : 'receipt');
    setIsReceiptOpen(true);
  };

  // Abrir detalhes
  const handleOpenDetails = (order) => {
    acknowledgeOrder(order.codigo);
    setSelectedOrder(order);
    setIsDetailsOpen(true);
  };

  // Filtra por período (mantendo pedidos em aberto de dias anteriores), busca, origem e pagamento
  const filteredOrders = useMemo(() => {
    const now = new Date(nowMs);
    const todayKey = toLocalDateKey(now);
    const sevenDaysDate = new Date(now);
    sevenDaysDate.setDate(sevenDaysDate.getDate() - 6);
    const sevenDaysAgoKey = toLocalDateKey(sevenDaysDate);
    const q = searchTerm.trim().toLowerCase();

    return orders.filter((order) => {
      const orderDateKey = order.dateKey || extractOrderDateKey(order);
      const isOpenOrder = order.normalizedStatus !== STATUS_PEDIDO.ENTREGUE;

      if (periodFilter === 'TODAY') {
        if (!isOpenOrder && orderDateKey !== todayKey) return false;
      } else if (periodFilter === '7DAYS') {
        if (!isOpenOrder && (!orderDateKey || orderDateKey < sevenDaysAgoKey)) return false;
      }

      if (q) {
        const codigoStr = String(order.codigo || '').toLowerCase();
        const matchesSearch =
          codigoStr.includes(q) ||
          `#${codigoStr}`.includes(q) ||
          (order.cli_nome && order.cli_nome.toLowerCase().includes(q)) ||
          (order.end_entrega && order.end_entrega.toLowerCase().includes(q));
        if (!matchesSearch) return false;
      }

      if (originFilter !== 'ALL' && order.normalizedOrigem !== originFilter) {
        return false;
      }

      if (onlyUnpaid && isOrderPaid(order)) {
        return false;
      }

      return true;
    });
  }, [orders, periodFilter, searchTerm, originFilter, onlyUnpaid, nowMs]);

  // Separa e ordena por coluna (FIFO nas ativas, LIFO em Concluídos)
  const { pendentes, emPreparo, saiuEntrega, entregues } = useMemo(() => {
    const sortFifo = (a, b) =>
      (getOrderTimestampMs(a) - getOrderTimestampMs(b)) ||
      (Number(a.codigo) - Number(b.codigo));
    const sortLifo = (a, b) =>
      (getOrderTimestampMs(b) - getOrderTimestampMs(a)) ||
      (Number(b.codigo) - Number(a.codigo));

    const nextPendentes = [];
    const nextEmPreparo = [];
    const nextSaiuEntrega = [];
    const nextEntregues = [];

    filteredOrders.forEach((o) => {
      switch (o.normalizedStatus) {
        case STATUS_PEDIDO.PENDENTE:
          nextPendentes.push(o);
          break;
        case STATUS_PEDIDO.EM_PREPARO:
          nextEmPreparo.push(o);
          break;
        case STATUS_PEDIDO.SAIU_ENTREGA:
          nextSaiuEntrega.push(o);
          break;
        case STATUS_PEDIDO.ENTREGUE:
          nextEntregues.push(o);
          break;
        default:
          break;
      }
    });

    nextPendentes.sort(sortFifo);
    nextEmPreparo.sort(sortFifo);
    nextSaiuEntrega.sort(sortFifo);
    nextEntregues.sort(sortLifo);

    return {
      pendentes: nextPendentes,
      emPreparo: nextEmPreparo,
      saiuEntrega: nextSaiuEntrega,
      entregues: nextEntregues,
    };
  }, [filteredOrders]);

  const activeCount = pendentes.length + emPreparo.length + saiuEntrega.length;
  const completedCount = entregues.length;
  const hasQuickFilters = Boolean(searchTerm.trim() || originFilter !== 'ALL' || onlyUnpaid);

  const columns = useMemo(
    () => [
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
    ],
    [pendentes, emPreparo, saiuEntrega, entregues]
  );

  const visibleColumns = showCompleted
    ? columns
    : columns.filter((col) => col.id !== STATUS_PEDIDO.ENTREGUE);

  const visibleMobileTotal = activeCount + (showCompleted ? completedCount : 0);

  const clearQuickFilters = () => {
    setSearchTerm('');
    setOriginFilter('ALL');
    setOnlyUnpaid(false);
  };

  return (
    <AdminLayout
      isMuted={isMuted}
      onToggleMute={toggleMute}
      onRefresh={() => loadOrders(false)}
      isRefreshing={isRefreshing}
      lastUpdated={lastUpdated}
    >
      <div className="space-y-5">
        {/* Cabeçalho da Página */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              Pedidos ao Vivo
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Acompanhe e avance os pedidos do delivery em tempo real
            </p>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-muted-foreground">
            <span className="px-3 py-1.5 rounded-xl border border-border bg-card font-semibold">
              Em andamento: <strong className="text-foreground tabular-nums">{activeCount}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl border border-border bg-card font-semibold">
              Concluídos:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                {completedCount}
              </strong>
            </span>
          </div>
        </div>

        {/* Barra de Organização e Filtros */}
        <div className="p-3 sm:p-3.5 rounded-2xl border border-border bg-card shadow-sm space-y-2.5">
          {/* Linha 1: Busca e Período */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar por #código, cliente ou endereço..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Buscar pedidos no Kanban"
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center rounded-xl border border-border bg-background p-0.5 self-start sm:self-auto shrink-0">
              {[
                { id: 'TODAY', label: 'Hoje' },
                { id: '7DAYS', label: '7 dias' },
                { id: 'ALL', label: 'Todos' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    periodFilter === opt.id
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Linha 2: Filtros Rápidos e Controles de Visualização */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-border bg-background p-0.5">
                {[
                  { id: 'ALL', label: 'Todas' },
                  { id: ORIGEM_PEDIDO.SITE, label: 'Site' },
                  { id: ORIGEM_PEDIDO.PDV_DELIVERY, label: 'PDV' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOriginFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      originFilter === opt.id
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setOnlyUnpaid((prev) => !prev)}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold transition-colors ${
                  onlyUnpaid
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                A cobrar
              </button>

              {hasQuickFilters && (
                <button
                  type="button"
                  onClick={clearQuickFilters}
                  className="h-8 px-2.5 rounded-xl text-[11px] font-bold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCompactCards((prev) => !prev)}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold transition-colors flex items-center gap-1.5 ${
                  compactCards
                    ? 'bg-primary/10 text-primary border-primary/30'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                {compactCards ? (
                  <LayoutGrid className="w-3.5 h-3.5" />
                ) : (
                  <LayoutList className="w-3.5 h-3.5" />
                )}
                <span>{compactCards ? 'Detalhado' : 'Compacto'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCompleted((prev) => !prev)}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold transition-colors flex items-center gap-1.5 ${
                  showCompleted
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                {showCompleted ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>Concluídos ({completedCount})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Barra de Notificação quando há pedidos chamando atenção */}
        {pendingAlertOrders.size > 0 && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-amber-500 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 font-bold text-xs sm:text-sm">
              <BellRing className="w-5 h-5 animate-pulse shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Atenção! Você possui {pendingAlertOrders.size} novo(s) pedido(s) pendente(s) aguardando confirmação!
              </span>
            </div>
            <button
              type="button"
              onClick={stopAlarmLoop}
              className="w-full sm:w-auto px-3.5 py-2 bg-amber-950 text-white rounded-lg text-xs font-semibold hover:bg-black transition-colors shrink-0"
            >
              Silenciar Campainha
            </button>
          </div>
        )}

        {/* Seletor rápido de coluna no Mobile (< 768px) */}
        <div className="md:hidden flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setMobileColumnFilter('ALL')}
            className={`px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 transition-colors ${
              mobileColumnFilter === 'ALL'
                ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                : 'bg-card text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            Todos ({visibleMobileTotal})
          </button>
          {visibleColumns.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => setMobileColumnFilter(col.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                mobileColumnFilter === col.id
                  ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground'
              }`}
            >
              <col.icon className="w-3.5 h-3.5 shrink-0" />
              <span>{col.title}</span>
              <span className="opacity-80 tabular-nums">({col.orders.length})</span>
            </button>
          ))}
        </div>

        {/* Grid Kanban */}
        <div
          className={`grid grid-cols-1 md:grid-cols-2 ${
            showCompleted ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
          } gap-4 sm:gap-5 items-start`}
        >
          {visibleColumns
            .filter((col) => mobileColumnFilter === 'ALL' || col.id === mobileColumnFilter)
            .map((col) => {
              const isCompletedCol = col.id === STATUS_PEDIDO.ENTREGUE;
              const renderedOrders = isCompletedCol
                ? col.orders.slice(0, completedLimit)
                : col.orders;
              const remainingCompleted = col.orders.length - renderedOrders.length;

              return (
                <div
                  key={col.id}
                  className={`rounded-2xl border border-border bg-card/50 flex flex-col md:max-h-[calc(100vh-14.5rem)] overflow-hidden min-w-0 ${
                    mobileColumnFilter !== 'ALL' && col.id !== mobileColumnFilter ? 'hidden md:flex' : ''
                  }`}
                >
                  {/* Header da Coluna */}
                  <div className={`px-4 py-3.5 border-b flex items-center justify-between gap-2 ${col.headerClass}`}>
                    <div className="flex items-center gap-2 font-bold text-sm min-w-0">
                      <col.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{col.title}</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-background/80 shadow-sm tabular-nums shrink-0">
                      {col.orders.length}
                    </span>
                  </div>

                  {/* Lista de Cards com Scroll */}
                  <div className={`flex-1 md:overflow-y-auto p-3 ${isCompletedCol || compactCards ? 'space-y-2' : 'space-y-3'}`}>
                    {isLoading ? (
                      <div className="p-8 text-center text-xs text-muted-foreground animate-pulse">
                        Carregando pedidos...
                      </div>
                    ) : col.orders.length === 0 ? (
                      <div className="p-6 sm:p-8 text-center text-xs text-muted-foreground italic border border-dashed border-border rounded-xl">
                        Nenhum pedido nesta etapa
                      </div>
                    ) : isCompletedCol ? (
                      <>
                        {renderedOrders.map((order) => {
                          const valorTotal = getOrderNetTotal(order);
                          const isPdvDelivery = order.normalizedOrigem === ORIGEM_PEDIDO.PDV_DELIVERY;
                          const elapsed = getOrderElapsedInfo(order, nowMs);
                          const timePart = order.hora_str ? String(order.hora_str).slice(0, 5) : '';
                          const datePart = elapsed.isPastDay ? formatOrderDateDisplay(order) : '';
                          const whenText = [datePart, timePart].filter(Boolean).join(' ');

                          return (
                            <div
                              key={order.codigo}
                              className="rounded-xl border border-border/80 bg-card/90 hover:bg-card px-3 py-2.5 transition-colors space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-extrabold text-xs text-foreground shrink-0">
                                    #{order.codigo}
                                  </span>
                                  {isPdvDelivery && (
                                    <span className="px-1 py-0.5 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 font-bold text-[9px] rounded uppercase shrink-0">
                                      PDV
                                    </span>
                                  )}
                                  <span className="font-semibold text-xs text-muted-foreground truncate">
                                    {order.cli_nome || 'Cliente Balcão'}
                                  </span>
                                </div>
                                <span className="font-extrabold text-xs text-primary shrink-0 tabular-nums">
                                  {formatCurrency(valorTotal)}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                <span className="truncate">
                                  {[whenText, formatOrderPayments(order)].filter(Boolean).join(' · ')}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDetails(order)}
                                    title="Ver Detalhes do Pedido"
                                    aria-label={`Ver detalhes do pedido ${order.codigo}`}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReceipt(order)}
                                    title="Imprimir Comanda 80mm"
                                    aria-label={`Imprimir comanda do pedido ${order.codigo}`}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        <div className="pt-1 space-y-1.5">
                          {remainingCompleted > 0 && (
                            <button
                              type="button"
                              onClick={() => setCompletedLimit((n) => n + 10)}
                              className="w-full py-2 px-3 rounded-xl border border-border bg-background hover:bg-muted text-[11px] font-bold text-foreground transition-colors flex items-center justify-center gap-1.5"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>Mostrar mais (+10) · restam {remainingCompleted}</span>
                            </button>
                          )}
                          <Link
                            to="/admin/historico"
                            className="w-full py-1.5 px-3 rounded-xl text-[11px] font-semibold text-muted-foreground hover:text-primary hover:bg-muted/60 transition-colors flex items-center justify-center gap-1.5"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Ver histórico completo</span>
                          </Link>
                        </div>
                      </>
                    ) : (
                      renderedOrders.map((order) => {
                        const isNewAlert = pendingAlertOrders.has(order.codigo);
                        const valorTotal = getOrderNetTotal(order);
                        const jaPago = isOrderPaid(order);
                        const isPdvDelivery = order.normalizedOrigem === ORIGEM_PEDIDO.PDV_DELIVERY;
                        const elapsed = getOrderElapsedInfo(order, nowMs);
                        const monitorWait =
                          order.normalizedStatus === STATUS_PEDIDO.PENDENTE ||
                          order.normalizedStatus === STATUS_PEDIDO.EM_PREPARO;

                        const elapsedBadgeClass =
                          monitorWait && elapsed.diffMinutes >= 45
                            ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30'
                            : monitorWait && elapsed.diffMinutes >= 25
                              ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30'
                              : 'text-muted-foreground bg-muted/60 border-border';

                        const totalItemsQty = (order.itens || []).reduce(
                          (acc, it) => acc + (Number(it.quantidade) || 0),
                          0
                        );
                        const firstItem = order.itens?.[0];

                        return (
                          <div
                            key={order.codigo}
                            className={`group rounded-xl border bg-card shadow-sm hover:shadow-md transition-all relative overflow-hidden ${
                              compactCards ? 'p-2.5 sm:p-3 space-y-2' : 'p-3.5 sm:p-4 space-y-3'
                            } ${
                              isNewAlert 
                                ? 'border-amber-500 ring-2 ring-amber-500/50 bg-amber-500/5' 
                                : 'border-border'
                            }`}
                          >
                            {/* Topo do Card */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold text-sm text-foreground">
                                    #{order.codigo}
                                  </span>
                                  {isPdvDelivery && (
                                    <span className="px-1.5 py-0.5 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 font-bold text-[9px] rounded uppercase">
                                      PDV
                                    </span>
                                  )}
                                  {isNewAlert && (
                                    <span className="px-1.5 py-0.5 bg-amber-500 text-amber-950 font-black text-[9px] rounded uppercase">
                                      Novo!
                                    </span>
                                  )}
                                  {elapsed.label && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold tabular-nums ${elapsedBadgeClass}`}
                                    >
                                      <Clock className="w-2.5 h-2.5 shrink-0" />
                                      <span>{elapsed.label}</span>
                                    </span>
                                  )}
                                  {elapsed.isPastDay && formatOrderDateDisplay(order) && (
                                    <span className="px-1.5 py-0.5 rounded border border-border bg-muted text-muted-foreground text-[9px] font-bold tabular-nums">
                                      {formatOrderDateDisplay(order)}
                                    </span>
                                  )}
                                </div>
                                <p className="font-bold text-xs text-muted-foreground truncate mt-0.5">
                                  {order.cli_nome || 'Cliente Balcão'}
                                </p>
                              </div>
                              <span className="font-black text-sm text-primary shrink-0 tabular-nums">
                                {formatCurrency(valorTotal)}
                              </span>
                            </div>

                            {compactCards ? (
                              <>
                                {/* Resumo em linha única no modo compacto */}
                                <div className="text-[11px] text-muted-foreground bg-muted/30 px-2.5 py-1.5 rounded-lg truncate">
                                  {firstItem ? (
                                    <>
                                      <span className="font-bold text-foreground tabular-nums">
                                        {totalItemsQty} {totalItemsQty === 1 ? 'item' : 'itens'}
                                      </span>
                                      {' · '}
                                      <span>
                                        {firstItem.quantidade}x {firstItem.nome}
                                      </span>
                                      {order.itens.length > 1 && (
                                        <span className="text-primary font-semibold">
                                          {' '}+{order.itens.length - 1}
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <span className="italic">Itens no balcão</span>
                                  )}
                                </div>

                                <div className="space-y-1 text-[11px] text-muted-foreground">
                                  {order.end_entrega && (
                                    <div className="flex items-center gap-1 min-w-0">
                                      <MapPin className="w-3 h-3 shrink-0 text-muted-foreground" />
                                      <span className="truncate">{order.end_entrega}</span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-1 min-w-0">
                                      <CreditCard className="w-3 h-3 text-muted-foreground shrink-0" />
                                      <span className="truncate">{formatOrderPayments(order)}</span>
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase border shrink-0 ${
                                        jaPago
                                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                      }`}
                                    >
                                      {jaPago ? 'Já pago' : 'Cobrar'}
                                    </span>
                                  </div>
                                </div>

                                <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDetails(order)}
                                      title="Ver Detalhes do Pedido"
                                      aria-label={`Ver detalhes do pedido ${order.codigo}`}
                                      className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenReceipt(order)}
                                      title="Imprimir Comanda 80mm"
                                      aria-label={`Imprimir comanda do pedido ${order.codigo}`}
                                      className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                    {order.normalizedStatus === STATUS_PEDIDO.EM_PREPARO && (
                                      <button
                                        type="button"
                                        onClick={() => handleNotifyMotoboy(order)}
                                        title="Avisar Motoboy no WhatsApp"
                                        aria-label={`Avisar motoboy do pedido ${order.codigo}`}
                                        className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>

                                  {STATUS_CONFIG[order.normalizedStatus]?.nextAction && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateStatus(order, STATUS_CONFIG[order.normalizedStatus].nextStatus)}
                                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1 shadow-sm transition-all active:scale-95 whitespace-nowrap ml-auto"
                                    >
                                      <span>{STATUS_CONFIG[order.normalizedStatus].nextAction}</span>
                                      <ArrowRight className="w-3 h-3 shrink-0" />
                                    </button>
                                  )}
                                </div>
                              </>
                            ) : (
                              <>
                                {/* Resumo de itens */}
                                <div className="text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg space-y-1">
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
                                <div className="space-y-1.5 text-[11px] text-muted-foreground">
                                  {order.end_entrega && (
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <MapPin className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                                      <span className="truncate">{order.end_entrega}</span>
                                    </div>
                                  )}
                                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-0.5">
                                    <span className="flex items-center gap-1">
                                      <CreditCard className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                      <span className="truncate max-w-[140px]">{formatOrderPayments(order)}</span>
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase border ${
                                        jaPago
                                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                      }`}
                                    >
                                      {jaPago ? 'Já pago' : 'Cobrar na entrega'}
                                    </span>
                                  </div>
                                  {Number(order.troco) > 0 && (
                                    <div className="text-amber-500 font-bold tabular-nums">
                                      Troco p/ {formatCurrency(order.troco)}
                                    </div>
                                  )}
                                </div>

                                {/* Ações do Card */}
                                <div className="pt-2.5 border-t border-border/60 flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDetails(order)}
                                      title="Ver Detalhes do Pedido"
                                      aria-label={`Ver detalhes do pedido ${order.codigo}`}
                                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenReceipt(order)}
                                      title="Imprimir Comanda 80mm"
                                      aria-label={`Imprimir comanda do pedido ${order.codigo}`}
                                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                    {order.normalizedStatus === STATUS_PEDIDO.EM_PREPARO && (
                                      <button
                                        type="button"
                                        onClick={() => handleNotifyMotoboy(order)}
                                        title="Avisar Motoboy no WhatsApp"
                                        aria-label={`Avisar motoboy do pedido ${order.codigo}`}
                                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>

                                  {/* Botão de Próxima Ação */}
                                  {STATUS_CONFIG[order.normalizedStatus]?.nextAction && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateStatus(order, STATUS_CONFIG[order.normalizedStatus].nextStatus)}
                                      className="px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1 shadow-sm transition-all active:scale-95 whitespace-nowrap ml-auto"
                                    >
                                      <span>{STATUS_CONFIG[order.normalizedStatus].nextAction}</span>
                                      <ArrowRight className="w-3 h-3 shrink-0" />
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
        </div>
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
        mode={receiptMode}
        onClose={() => setIsReceiptOpen(false)}
      />
    </AdminLayout>
  );
}
