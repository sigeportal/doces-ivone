// Camada base para comunicação com a API externa
const API_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) ||
  (typeof process !== 'undefined' && process.env?.VITE_API_URL) ||
  'https://servidor-doces-ivone-fboxwqyjfq-rj.a.run.app/v1';

const API_TOKEN_KEY = 'api_jwt_token';
const USER_SESSION_KEY = 'user_session';

let tokenPromise = null;

function dispatchSessionChanged() {
  if (
    typeof window !== 'undefined' &&
    typeof window.dispatchEvent === 'function' &&
    typeof Event === 'function'
  ) {
    window.dispatchEvent(new Event('user_session_changed'));
  }
}

export function isValidUserSession(user) {
  if (!user || typeof user !== 'object') return false;
  const numericId = Number(user.id ?? user.codigo);
  const hasValidId = Number.isInteger(numericId) && numericId > 0;
  const hasIdentity = Boolean(
    (typeof user.email === 'string' && user.email.trim()) ||
      (typeof user.firebaseUid === 'string' && user.firebaseUid.trim())
  );
  return hasValidId && hasIdentity;
}

export function getStoredUserSession() {
  try {
    const raw = localStorage.getItem(USER_SESSION_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!isValidUserSession(parsed)) {
      // Auto-migração/limpeza de sessões legadas corrompidas (ex.: {"token": "..."})
      if (parsed?.token && !localStorage.getItem(API_TOKEN_KEY)) {
        localStorage.setItem(API_TOKEN_KEY, parsed.token);
      }
      localStorage.removeItem(USER_SESSION_KEY);
      return null;
    }

    return {
      ...parsed,
      id: Number(parsed.id ?? parsed.codigo),
    };
  } catch {
    localStorage.removeItem(USER_SESSION_KEY);
    return null;
  }
}

// Helper para gerenciar o token JWT técnico da API separado da sessão do cliente
export const TokenService = {
  getToken() {
    const token = localStorage.getItem(API_TOKEN_KEY);
    return token || null;
  },

  setToken(token) {
    if (token) {
      localStorage.setItem(API_TOKEN_KEY, token);
    }
  },

  clearToken() {
    localStorage.removeItem(API_TOKEN_KEY);
  },

  async fetchAndSetNewToken() {
    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          login: 'ADM',
          senha: '3694',
        }),
      });

      if (!response.ok) {
        throw new Error('Falha ao obter o token JWT');
      }

      const data = await response.json();
      const newToken = data['token'];
      if (!newToken) {
        throw new Error('Token não encontrado na resposta da API');
      }

      this.setToken(newToken);
      return newToken;
    } catch (error) {
      this.clearToken();
      throw error;
    }
  },
};

async function parseApiResponse(response) {
  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  let data = null;

  if (text && text.trim()) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && (data.error || data.message)) ||
      (typeof data === 'string' && data) ||
      `Erro HTTP ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

// Helper para fazer requisições autenticadas na API
export async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;

  let token = TokenService.getToken();

  if (!token) {
    if (!tokenPromise) {
      tokenPromise = TokenService.fetchAndSetNewToken();
    }

    try {
      token = await tokenPromise;
    } finally {
      tokenPromise = null;
    }
  }

  const config = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  };

  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, config);

  // Se o token expirou, renova uma vez e refaz a requisição
  if (response.status === 401) {
    TokenService.clearToken();
    token = await TokenService.fetchAndSetNewToken();
    config.headers['Authorization'] = `Bearer ${token}`;
    const newResponse = await fetch(url, config);
    return await parseApiResponse(newResponse);
  }

  return await parseApiResponse(response);
}

// Serviço de Produtos
export const ProductService = {
  async list(filters = {}) {
    if (filters.category && filters.category !== 'todos') {
      const categoryFilters = {
        limit: filters.limit,
        page: filters.page,
      };
      return await CategoryService.getProductsByCategory(filters.category, categoryFilters);
    }

    let queryParams = 'PRO_ESTADO=1';

    if (filters.limit) {
      queryParams += `&limit=${filters.limit}`;
    }

    if (filters.page) {
      queryParams += `&page=${filters.page}`;
    }

    if (filters.search) {
      queryParams += `&PRO_NOME=${encodeURIComponent(filters.search)}`;
    }

    const data = await apiRequest(`/produtos?${queryParams}`, { method: 'GET' });
    return Array.isArray(data) ? data : [];
  },

  async getById(id) {
    return await apiRequest(`/produtos/${id}`, { method: 'GET' });
  },

  async create(productData) {
    return await apiRequest('/produtos', {
      method: 'POST',
      body: JSON.stringify(productData),
    });
  },

  async update(productData) {
    return await apiRequest('/produtos', {
      method: 'PUT',
      body: JSON.stringify(productData),
    });
  },

  async delete(id) {
    return await apiRequest(`/produtos/${id}`, { method: 'DELETE' });
  },
};

// Serviço de Horários de Funcionamento
export const WorkingHoursService = {
  async list() {
    return await apiRequest('/horarioFuncionamento', { method: 'GET' });
  },
};

// Serviço de Pedidos
export const OrderService = {
  async list(filters = {}) {
    const customerId = Number(filters?.customer_id);
    if (!filters?.customer_id || !Number.isInteger(customerId) || customerId <= 0) {
      return [];
    }
    const data = await apiRequest(`/pedidos/cliente/${customerId}`, { method: 'GET' });
    return Array.isArray(data) ? data : [];
  },

  async getById(id) {
    return await apiRequest(`/pedidos/${id}`, { method: 'GET' });
  },

  async create(orderData) {
    return await apiRequest('/pedidos', {
      method: 'POST',
      body: JSON.stringify(orderData),
    });
  },

  async update(orderData) {
    return await apiRequest('/pedidos', {
      method: 'PUT',
      body: JSON.stringify(orderData),
    });
  },

  async updateStatus(id, status) {
    const order = await this.getById(id);
    order.Estado = status;
    return await this.update(order);
  },

  async delete(id) {
    return await apiRequest(`/pedidos/${id}`, { method: 'DELETE' });
  },
};

// Serviço de Itens de Pedido
export const OrderItemService = {
  async list() {
    return await apiRequest('/pedEst', { method: 'GET' });
  },

  async getById(id) {
    return await apiRequest(`/pedEst/${id}`, { method: 'GET' });
  },

  async create(itemData) {
    return await apiRequest('/pedEst', {
      method: 'POST',
      body: JSON.stringify(itemData),
    });
  },

  async update(itemData) {
    return await apiRequest('/pedEst', {
      method: 'PUT',
      body: JSON.stringify(itemData),
    });
  },

  async delete(id) {
    return await apiRequest(`/pedEst/${id}`, { method: 'DELETE' });
  },
};

// Serviço de Autenticação do Cliente
export const AuthService = {
  async criaUsuario(user) {
    return await apiRequest('/criaUsuario', {
      method: 'POST',
      body: JSON.stringify({
        nome: user.displayName,
        email: user.email,
        telefone: user.phoneNumber || '',
        endereco: user.address || '',
      }),
    });
  },

  setSession(sessionData) {
    if (!isValidUserSession(sessionData)) {
      throw new Error('Sessão de usuário inválida');
    }

    const cleanSession = {
      id: Number(sessionData.id ?? sessionData.codigo),
      name: sessionData.name || sessionData.nome || 'Cliente',
      email: (sessionData.email || '').trim(),
      phone: sessionData.phone || sessionData.telefone || '',
      address: sessionData.address || sessionData.endereco || '',
      firebaseUid: sessionData.firebaseUid || '',
    };

    localStorage.setItem(USER_SESSION_KEY, JSON.stringify(cleanSession));
    dispatchSessionChanged();
    return cleanSession;
  },

  async logout() {
    // Limpa apenas a sessão do cliente, preservando api_jwt_token para o cardápio
    localStorage.removeItem(USER_SESSION_KEY);
    dispatchSessionChanged();

    if (typeof window !== 'undefined' && window.firebase?.auth) {
      await window.firebase.auth().signOut();
    }

    return Promise.resolve();
  },

  async getCurrentUser() {
    return getStoredUserSession();
  },

  async updateProfile(userData) {
    const currentUser = getStoredUserSession();
    if (!currentUser) {
      throw new Error('Usuário não autenticado');
    }

    const updatedUser = {
      ...currentUser,
      ...userData,
      id: currentUser.id,
    };

    await apiRequest('/clientes', {
      method: 'PUT',
      body: JSON.stringify({
        codigo: updatedUser.id,
        nome: updatedUser.name,
        endereco: updatedUser.address,
        telefone: updatedUser.phone,
        email: updatedUser.email,
      }),
    });

    return this.setSession(updatedUser);
  },

  async isAuthenticated() {
    return Boolean(getStoredUserSession());
  },
};

// Serviço de Adicionais
export const AdditionalService = {
  async getByCategory(categoryId) {
    try {
      return await apiRequest(`/adicionais/categoria/${categoryId}`, { method: 'GET' });
    } catch {
      return [];
    }
  },
};

// Serviço de Categorias
export const CategoryService = {
  async list() {
    return await apiRequest('/categorias', { method: 'GET' });
  },

  async getById(id) {
    return await apiRequest(`/categorias/${id}`, { method: 'GET' });
  },

  async getProductsByCategory(id, filters = {}) {
    let queryParams = '';

    if (filters.limit) {
      queryParams += `${queryParams ? '&' : '?'}limit=${filters.limit}`;
    }

    if (filters.page) {
      queryParams += `${queryParams ? '&' : '?'}page=${filters.page}`;
    }

    return await apiRequest(`/categorias/produtos/${id}${queryParams}`, { method: 'GET' });
  },

  async create(categoryData) {
    return await apiRequest('/categorias', {
      method: 'POST',
      body: JSON.stringify(categoryData),
    });
  },

  async update(categoryData) {
    return await apiRequest('/categorias', {
      method: 'PUT',
      body: JSON.stringify(categoryData),
    });
  },

  async delete(id) {
    return await apiRequest(`/categorias/${id}`, { method: 'DELETE' });
  },
};

// Transformadores: Converter formato da API para formato do frontend
export function transformAPIProduct(apiProduct) {
  const options = Array.isArray(apiProduct.opcoes) ? apiProduct.opcoes : [];
  return {
    id: apiProduct.codigo,
    name: apiProduct.nome,
    description: apiProduct.descricao || '',
    price: parseFloat(apiProduct.valor || 0),
    category: apiProduct.codCategoria,
    image_url: apiProduct.imagem || '',
    available: apiProduct.estado,
    preparation_time: 30,
    created_date: new Date().toISOString(),
    updated_date: new Date().toISOString(),
    isWeightBased: options.length > 0,
    weightOptions: options.map((option) => ({
      id: option.codigo,
      weight: option.peso,
      description: `Peso: ${option.peso / 1000 > 1 ? option.peso / 1000 + 'kg' : option.peso + 'g'}`,
      price: parseFloat((apiProduct.valor * option.peso) / 1000 || option.valor || 0),
    })),
  };
}

export function transformAPIOrder(apiOrder) {
  const convertDate = (date) => {
    const data = new Date(date);
    const opcoes = {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      timeZone: 'UTC',
    };
    return data.toLocaleDateString('pt-BR', opcoes);
  };

  const convertHour = (hora) => {
    if (hora === null || hora === undefined || Number.isNaN(Number(hora))) {
      return '';
    }
    const totalMilissegundos = Math.round(Number(hora) * 86400000);
    const data = new Date(totalMilissegundos);
    const horas = String(((data.getUTCHours() - 4) + 24) % 24).padStart(2, '0');
    const minutos = String(data.getUTCMinutes()).padStart(2, '0');
    const segundos = String(data.getUTCSeconds()).padStart(2, '0');
    return `${horas}:${minutos}:${segundos}`;
  };

  return {
    id: apiOrder.codigo,
    customer_name: apiOrder.cli_nome || '',
    customer_phone: apiOrder.cpf_cnpj || '',
    delivery_address: apiOrder.end_entrega || '',
    items: apiOrder.itens || [],
    subtotal: parseFloat(apiOrder.valor || 0),
    delivery_fee: parseFloat(apiOrder.taxa_entrega || 0),
    total_amount: parseFloat(apiOrder.valor || 0) + parseFloat(apiOrder.taxa_entrega || 0),
    status: apiOrder.estado ?? '0',
    payment_method:
      apiOrder.tipo_pgm === 0 ? 'dinheiro' : apiOrder.tipo_pgm === 1 ? 'cartao' : 'pix',
    payment_status: apiOrder.vlr_pago > 0 ? 'aprovado' : 'pendente',
    notes: apiOrder.obs || '',
    estimated_delivery: apiOrder.tempo_previsto || null,
    created_date: convertDate(apiOrder.data),
    updated_date: convertDate(apiOrder.data),
    hour: convertHour(apiOrder.hora),
    created_by: apiOrder.cli_nome || '',
  };
}

export function transformAPICategory(apiCategory) {
  return {
    id: apiCategory.codigo,
    name: apiCategory.nome,
    image: apiCategory.imagem || '',
  };
}

export function transformProductToAPI(product) {
  return {
    Codigo: product.id || 0,
    Nome: product.name,
    Descricao: product.description || '',
    Valor: parseFloat(product.price),
    CodCategoria: product.category,
    Imagem: product.image_url || '',
    Estado: product.available,
  };
}

export function transformOrderToAPI(order) {
  let tipoPgm = 0;
  if (order.payment_method === 'dinheiro') tipoPgm = 0;
  else if (order.payment_method === 'cartao') tipoPgm = 1;
  else if (order.payment_method === 'pix') tipoPgm = 2;

  return {
    Codigo: order.id || 0,
    Data: order.date || new Date().toDateString().split(' ')[0],
    Cli: order.customer_id || 0,
    Valor: parseFloat(order.subtotal || 0),
    Obs: order.notes || '',
    Troco: 0,
    Taxa_entrega: parseFloat(order.delivery_fee || 0),
    Cli_nome: order.customer_name,
    End_entrega: order.delivery_address,
    Tipo_pgm: tipoPgm,
    Hora: new Date().toTimeString().split(' ')[0],
    Tempo_previsto: order.estimated_delivery
      ? new Date(order.estimated_delivery).toTimeString().split(' ')[0]
      : null,
    Cpf_cnpj: order.customer_phone || '',
    Estado: order.status || 'pendente',
    Vlr_pago: order.payment_status === 'aprovado' ? parseFloat(order.total_amount) : 0,
    Itens: (order.items || []).map((item) => ({
      Pro: item.product_id,
      Nome: item.product_name,
      Quantidade: item.quantity,
      Valor: parseFloat(item.unit_price),
      Adicionais: (item.additionals || []).map((additional) => ({
        codigo: additional.codigo,
        quantidade: additional.quantidade || 1,
        Nome: additional.nome,
        valor: additional.valor,
      })),
    })),
  };
}

export function transformCategoryToAPI(category) {
  return {
    Codigo: category.id || 0,
    Nome: category.name,
    imagem: category.image || '',
  };
}
