import { AdminAuthService } from './adminAuth';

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
};

export function parseOrderStatus(statusRaw) {
  if (typeof statusRaw === 'number') return statusRaw;
  if (!statusRaw) return 0;
  const parsed = parseInt(statusRaw, 10);
  if (!isNaN(parsed)) return parsed;

  const lower = String(statusRaw).toLowerCase();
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
      return 'Cartão';
    case 2:
      return 'PIX';
    default:
      return 'Não informado';
  }
}

export function formatMotoboyMessage(pedido) {
  const codigo = pedido.codigo;
  const cliente = pedido.cli_nome || 'Cliente';
  const endereco = pedido.end_entrega || 'Retirada no balcão';
  const valor = Number(pedido.valor) || 0;
  const taxaEntrega = Number(pedido.taxa_entrega) || 0;
  const valorTotal = valor + taxaEntrega;
  const troco = Number(pedido.troco) || 0;
  const metodoPagamento = formatPaymentMethod(pedido.tipo_pgm);
  let obs = pedido.obs?.trim() || 'Nenhuma';

  let instrucaoPagamento = metodoPagamento;
  if (metodoPagamento === 'Cartão') {
    instrucaoPagamento = 'Cartão (Levar maquininha)';
  } else if (metodoPagamento === 'PIX') {
    instrucaoPagamento = 'PIX (Cliente orientado a pagar)';
  } else if (metodoPagamento === 'Dinheiro' && troco > 0) {
    instrucaoPagamento = `Dinheiro (Levar troco para ${formatCurrency(troco)})`;
  }

  return `*NOVA ENTREGA - DOCES IVONE* 🛵
-----------------------------------
*Pedido Nº:* #${codigo}
*Cliente:* ${cliente}
*Endereço:* ${endereco}

-----------------------------------
*Valor a Cobrar:* ${formatCurrency(valorTotal)}
*Forma de Pagamento:* ${instrucaoPagamento}
*Observações:* ${obs}
-----------------------------------
_Por favor confirme o recebimento desta corrida!_`;
}

export const AdminOrdersService = {
  async fetchOrders() {
    // Busca os pedidos da API
    const data = await adminRequest('/pedidos', { method: 'GET' });
    const orders = Array.isArray(data) ? data : [];
    return orders.map((order) => ({
      ...order,
      normalizedStatus: parseOrderStatus(order.estado),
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
    };

    return await adminRequest('/pedidos', {
      method: 'PUT',
      body: JSON.stringify(payload),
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

    if (motoboyPhone) {
      // Limpa caracteres especiais do telefone
      const cleanPhone = String(motoboyPhone).replace(/\D/g, '');
      const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;

      // Tenta enviar via gateway se disponível ou gera URL do WhatsApp Web
      try {
        await fetch('https://api-chat.portalsoft.net.br/api/messages/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer portal3694',
          },
          body: JSON.stringify({
            number: fullPhone,
            body: message,
          }),
        });
        return { success: true, method: 'api' };
      } catch (err) {
        console.warn('Falha na API direta do WhatsApp, abrindo fallback link:', err);
        const waUrl = `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
        return { success: true, method: 'link' };
      }
    } else {
      // Se não houver telefone configurado, abre WhatsApp para escolher contato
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
