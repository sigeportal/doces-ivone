import { AdminAuthService } from './adminAuth.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://servidor-doces-ivone-fboxwqyjfq-rj.a.run.app/v1';

async function pdvRequest(endpoint, options = {}) {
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
    let parsedMsg = errorText;
    try {
      const jsonErr = JSON.parse(errorText);
      if (jsonErr?.error) parsedMsg = jsonErr.error;
    } catch {
      // mantém texto bruto
    }
    throw new Error(parsedMsg || `Erro na requisição: HTTP ${response.status}`);
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return null;
}

export const AdminPdvService = {
  async getMesas() {
    const data = await pdvRequest('/mesas', { method: 'GET' });
    return Array.isArray(data) ? data : [];
  },

  async createMesa(nome) {
    return await pdvRequest('/mesas', {
      method: 'POST',
      body: JSON.stringify({ nome }),
    });
  },

  async updateMesa(codigo, nome) {
    return await pdvRequest(`/mesas/${codigo}`, {
      method: 'PUT',
      body: JSON.stringify({ nome }),
    });
  },

  async deleteMesa(codigo) {
    return await pdvRequest(`/mesas/${codigo}`, {
      method: 'DELETE',
    });
  },

  async getMesaConta(codigo) {
    return await pdvRequest(`/mesas/${codigo}/conta`, { method: 'GET' });
  },

  async addMesaItens(codigo, payload) {
    return await pdvRequest(`/mesas/${codigo}/itens`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async removeMesaItem(codigo, itemId) {
    return await pdvRequest(`/mesas/${codigo}/itens/${itemId}`, {
      method: 'DELETE',
    });
  },

  async fecharMesa(codigo, payload) {
    return await pdvRequest(`/mesas/${codigo}/fechar`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async criarPedidoDireto(payload) {
    return await pdvRequest('/pedidos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getAdicionaisPorCategoria(categoriaId) {
    if (!categoriaId) return [];
    try {
      const data = await pdvRequest(`/adicionais/categoria/${categoriaId}`, { method: 'GET' });
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },
};
