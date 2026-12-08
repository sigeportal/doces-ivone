import { AdminAuthService } from './adminAuth';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://servidor-doces-ivone-fboxwqyjfq-rj.a.run.app/v1';

async function adminFetch(endpoint, options = {}) {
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
    throw new Error('Sessão expirada.');
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `Erro HTTP ${response.status}`);
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return null;
}

export const AdminCatalogService = {
  // --- Categorias ---
  async getCategories() {
    const data = await adminFetch('/categorias', { method: 'GET' });
    return Array.isArray(data) ? data : [];
  },

  async createCategory(categoria) {
    return await adminFetch('/categorias', {
      method: 'POST',
      body: JSON.stringify({
        nome: categoria.nome,
        imagem: categoria.imagem || '',
      }),
    });
  },

  async updateCategory(categoria) {
    return await adminFetch('/categorias', {
      method: 'PUT',
      body: JSON.stringify(categoria),
    });
  },

  async deleteCategory(id) {
    return await adminFetch(`/categorias/${id}`, { method: 'DELETE' });
  },

  // --- Produtos ---
  async getProducts() {
    const data = await adminFetch('/produtos?limit=200', { method: 'GET' });
    return Array.isArray(data) ? data : [];
  },

  async createProduct(produto) {
    return await adminFetch('/produtos', {
      method: 'POST',
      body: JSON.stringify({
        nome: produto.nome,
        valor: Number(produto.valor) || 0,
        imagem: produto.imagem || '',
        codCategoria: Number(produto.codCategoria) || 1,
        descricao: produto.descricao || '',
        estado: produto.estado !== undefined ? Number(produto.estado) : 1,
      }),
    });
  },

  async updateProduct(produto) {
    return await adminFetch('/produtos', {
      method: 'PUT',
      body: JSON.stringify({
        codigo: Number(produto.codigo),
        nome: produto.nome,
        valor: Number(produto.valor) || 0,
        imagem: produto.imagem || '',
        codCategoria: Number(produto.codCategoria) || 1,
        descricao: produto.descricao || '',
        estado: produto.estado !== undefined ? Number(produto.estado) : 1,
      }),
    });
  },

  async deleteProduct(id) {
    return await adminFetch(`/produtos/${id}`, { method: 'DELETE' });
  },

  // --- Horários de Funcionamento ---
  async getOperatingHours() {
    try {
      const data = await adminFetch('/horarioFuncionamento', { method: 'GET' });
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },

  async updateOperatingHour(item) {
    return await adminFetch('/horarioFuncionamento', {
      method: 'PUT',
      body: JSON.stringify({
        codigo: item.codigo,
        dia: item.dia,
        inicio: item.inicio,
        fim: item.fim,
        funcionaInt: item.funciona ? 1 : 0,
      }),
    });
  },
};
