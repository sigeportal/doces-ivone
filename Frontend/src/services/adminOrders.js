import { AdminAuthService } from './adminAuth.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://servidor-doces-ivone-fboxwqyjfq-rj.a.run.app/v1';

async function adminRequest(endpoint, options = {}) {
  const token = AdminAuthService.getToken();

  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

  if (response.status === 401) {
    AdminAuthService.logout();
    window.location.href = '/admin/login';
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `Erro na requisição: HTTP ${response.status}`);
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return null;
}

export const STATUS_PEDIDO = {
  PENDENTE: 0,
  EM_PREPARO: 1,
  SAIU_ENTREGA: 2,
  ENTREGUE: 3,
  CANCELADO: 4,
};

export const STATUS_CONFIG = {
  0: {
    id: 0,
    label: 'Pendente',
    description: 'Aguardando confirmação',
    badgeClass: 'bg-amber-500/10 text-amber-500 border-amber-500/30',
    color: '#f59e0b',
    nextAction: 'Aceitar Pedido',
    nextStatus: 1,
  },
  1: {
    id: 1,
    label: 'Em Preparo',
    description: 'Na cozinha / montagem',
    badgeClass: 'bg-blue-500/10 text-blue-500 border-blue-500/30',
    color: '#3b82f6',
    nextAction: 'Despachar Entrega',
    nextStatus: 2,
  },
  2: {
    id: 2,
    label: 'Saiu para Entrega',
    description: 'Em rota com entregador',
    badgeClass: 'bg-purple-500/10 text-purple-500 border-purple-500/30',
    color: '#a855f7',
    nextAction: 'Marcar como Entregue',
    nextStatus: 3,
  },
  3: {
    id: 3,
    label: 'Entregue',
    description: 'Finalizado com sucesso',
    badgeClass: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30',
    color: '#10b981',
    nextAction: null,
    nextStatus: null,
  },
  4: {
    id: 4,
    label: 'Cancelado',
    description: 'Lançamento cancelado',
    badgeClass: 'bg-rose-500/10 text-rose-500 border-rose-500/30',
    color: '#f43f5e',
    nextAction: null,
    nextStatus: null,
  },
};

export const ORIGEM_PEDIDO = {
  SITE: 'SITE',
  PDV_BALCAO: 'PDV_BALCAO',
  PDV_DELIVERY: 'PDV_DELIVERY',
  PDV_MESA: 'PDV_MESA',
};

export const ORIGEM_CONFIG = {
  SITE: {
    id: 'SITE',
    label: 'Delivery Site',
    badgeClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30',
  },
  PDV_DELIVERY: {
    id: 'PDV_DELIVERY',
    label: 'PDV Delivery',
    badgeClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
  },
  PDV_BALCAO: {
    id: 'PDV_BALCAO',
    label: 'Balcão / Retirada',
    badgeClass: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30',
  },
  PDV_MESA: {
    id: 'PDV_MESA',
    label: 'Mesa',
    badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
  },
};

export const PAYMENT_METHODS = [
  { id: 0, label: 'Dinheiro', shortLabel: 'Dinheiro' },
  { id: 1, label: 'Cartão Crédito (à vista)', shortLabel: 'Crédito' },
  { id: 3, label: 'Cartão Débito', shortLabel: 'Débito' },
  { id: 2, label: 'PIX', shortLabel: 'PIX' },
];

export function normalizeOrderOrigin(origemRaw) {
  const upper = String(origemRaw || '').trim().toUpperCase();
  if (!upper) return ORIGEM_PEDIDO.SITE;
  if (ORIGEM_CONFIG[upper]) return upper;
  return ORIGEM_PEDIDO.SITE;
}

export function getOriginLabel(pedido) {
  const origem = normalizeOrderOrigin(pedido?.normalizedOrigem || pedido?.origem);
  if (origem === ORIGEM_PEDIDO.PDV_MESA) {
    const mesaNum = Number(pedido?.mesa) || 0;
    return mesaNum > 0 ? `Mesa ${String(mesaNum).padStart(2, '0')}` : 'Mesa';
  }
  return ORIGEM_CONFIG[origem]?.label || 'Delivery Site';
}

export function parseOrderStatus(statusRaw) {
  if (typeof statusRaw === 'number') return statusRaw;
  if (!statusRaw) return 0;
  const parsed = parseInt(statusRaw, 10);
  if (!isNaN(parsed)) return parsed;

  const lower = String(statusRaw).toLowerCase();
  if (lower.includes('cancel')) return 4;
  if (lower.includes('preparo')) return 1;
  if (lower.includes('entrega') || lower.includes('saiu')) return 2;
  if (lower.includes('entregue') || lower.includes('concluido')) return 3;
  return 0;
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
}

export function formatPaymentMethod(type) {
  switch (Number(type)) {
    case 0:
      return 'Dinheiro';
    case 1:
      return 'Cartão Crédito';
    case 2:
      return 'PIX';
    case 3:
      return 'Cartão Débito';
    case 9:
      return 'Misto / Dividido';
    default:
      return 'Não informado';
  }
}

export function formatOrderPayments(pedido) {
  const pagamentos = Array.isArray(pedido?.pagamentos) ? pedido.pagamentos : [];
  if (pagamentos.length === 0) {
    return formatPaymentMethod(pedido?.tipo_pgm);
  }
  if (pagamentos.length === 1) {
    return formatPaymentMethod(pagamentos[0].tipo_pgm);
  }
  return pagamentos
    .map((p) => `${formatPaymentMethod(p.tipo_pgm)} ${formatCurrency(p.valor)}`)
    .join(' + ');
}

export function getOrderNetTotal(pedido) {
  const valor = Number(pedido?.valor) || 0;
  const taxaEntrega = Number(pedido?.taxa_entrega) || 0;
  const desconto = Number(pedido?.desconto) || 0;
  return Math.max(0, valor + taxaEntrega - desconto);
}

export function isOrderPaid(pedido) {
  const pagoFlag = String(pedido?.pago || '').trim().toUpperCase();
  if (pagoFlag === 'S') return true;
  if (pagoFlag === 'N') return false;
  return (Number(pedido?.vlr_pago) || 0) > 0;
}

export function extractOrderDateKey(pedido) {
  if (pedido?.data_iso && /^\d{4}-\d{2}-\d{2}$/.test(String(pedido.data_iso).trim())) {
    return String(pedido.data_iso).trim();
  }
  const raw = pedido?.data;
  if (!raw) return '';
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatOrderDateDisplay(pedido) {
  const key = extractOrderDateKey(pedido);
  if (!key) return '';
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

export function formatMotoboyMessage(pedido) {
  const codigo = pedido.codigo;
  const cliente = pedido.cli_nome || 'Cliente';
  const endereco = pedido.end_entrega || 'Retirada no balcão';
  const valorTotal = getOrderNetTotal(pedido);
  const troco = Number(pedido.troco) || 0;
  const metodoPagamento = formatOrderPayments(pedido);
  const jaPago = isOrderPaid(pedido);
  const obs = pedido.obs?.trim() || 'Nenhuma';

  let linhaPagamento;
  if (jaPago) {
    linhaPagamento = `*Status do Pagamento:* ✅ JÁ PAGO (${metodoPagamento}) — NÃO COBRAR`;
  } else {
    let instrucaoPagamento = metodoPagamento;
    if (Number(pedido.tipo_pgm) === 1 || Number(pedido.tipo_pgm) === 3) {
      instrucaoPagamento = `${metodoPagamento} (Levar maquininha)`;
    } else if (Number(pedido.tipo_pgm) === 2) {
      instrucaoPagamento = 'PIX (Confirmar na entrega)';
    } else if (Number(pedido.tipo_pgm) === 0 && troco > 0) {
      instrucaoPagamento = `Dinheiro (Levar troco para ${formatCurrency(troco)})`;
    }
    linhaPagamento = `*Valor a Cobrar:* 💰 ${formatCurrency(valorTotal)}\n*Forma de Pagamento:* ${instrucaoPagamento}`;
  }

  return `*NOVA ENTREGA - DOCES IVONE* 🛵
-----------------------------------
*Pedido Nº:* #${codigo}
*Cliente:* ${cliente}
*Endereço:* ${endereco}

-----------------------------------
${linhaPagamento}
*Observações:* ${obs}
-----------------------------------
_Por favor confirme o recebimento desta corrida!_`;
}

export const AdminOrdersService = {
  async fetchOrders(filters = {}) {
    const params = new URLSearchParams();
    params.set('limit', filters.limit !== undefined ? String(filters.limit) : '0');
    if (filters.page !== undefined) params.set('page', String(filters.page));
    if (filters.data_inicio) params.set('data_inicio', filters.data_inicio);
    if (filters.data_fim) params.set('data_fim', filters.data_fim);
    if (filters.origem && filters.origem !== 'ALL') params.set('origem', filters.origem);
    if (filters.incluir_em_aberto) params.set('incluir_em_aberto', '1');
    if (filters.apenas_delivery) params.set('apenas_delivery', '1');

    const qs = params.toString();
    const data = await adminRequest(`/pedidos${qs ? `?${qs}` : ''}`, { method: 'GET' });
    const orders = Array.isArray(data) ? data : [];
    return orders.map((order) => ({
      ...order,
      normalizedStatus: parseOrderStatus(order.estado),
      normalizedOrigem: normalizeOrderOrigin(order.origem),
      isPaid: isOrderPaid(order),
      netTotal: getOrderNetTotal(order),
      dateKey: extractOrderDateKey(order),
    }));
  },

  async updateStatus(pedido, newStatus) {
    const payload = {
      codigo: pedido.codigo,
      data: pedido.data,
      hora: pedido.hora,
      valor: pedido.valor,
      vlr_pago: pedido.vlr_pago,
      estado: String(newStatus),
      troco: pedido.troco,
      end_entrega: pedido.end_entrega,
      tipo_pgm: pedido.tipo_pgm,
      tempo_previsto: pedido.tempo_previsto,
      obs: pedido.obs,
      cli: pedido.cli,
      cli_nome: pedido.cli_nome,
      taxa_entrega: pedido.taxa_entrega,
      mesa: pedido.mesa || 0,
      origem: normalizeOrderOrigin(pedido.origem),
      status_ficha: pedido.status_ficha || '',
      desconto: pedido.desconto || 0,
      pago: pedido.pago || (isOrderPaid(pedido) ? 'S' : 'N'),
    };

    return await adminRequest('/pedidos', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async cancelOrder(orderId) {
    return await adminRequest(`/pedidos/${orderId}/cancelar`, {
      method: 'PUT',
      body: JSON.stringify({}),
    });
  },

  async fetchMotoboy(id = 1) {
    try {
      const data = await adminRequest(`/entregador/${id}`, { method: 'GET' });
      return data;
    } catch (e) {
      console.warn('Não foi possível carregar entregador padrão:', e);
      return null;
    }
  },

  async sendMotoboyNotification(pedido, motoboyPhone) {
    const message = formatMotoboyMessage(pedido);

    if (motoboyPhone && pedido?.codigo) {
      const cleanPhone = String(motoboyPhone).replace(/\D/g, '');
      const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;

      try {
        await adminRequest(`/pedidos/${pedido.codigo}/notificar-motoboy`, {
          method: 'POST',
          body: JSON.stringify({
            telefone: fullPhone,
            mensagem: message,
          }),
        });
        return { success: true, method: 'api' };
      } catch (err) {
        if (err?.message?.includes('Sessão expirada')) {
          throw err;
        }
        console.warn('Falha na API do backend para WhatsApp, abrindo fallback link:', err);
        const waUrl = `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
        return { success: true, method: 'link' };
      }
    } else {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(waUrl, '_blank');
      return { success: true, method: 'link' };
    }
  },

  async fetchWorkingHours() {
    try {
      const data = await adminRequest('/funcionamento', { method: 'GET' });
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },
};
