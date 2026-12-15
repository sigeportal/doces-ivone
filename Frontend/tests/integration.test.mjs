import test from 'node:test';
import assert from 'node:assert/strict';

// Mock leve em memória de localStorage e window antes de exercitar os serviços
function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

const memoryStorage = createMemoryStorage();
const dispatchedEvents = [];

globalThis.localStorage = memoryStorage;
globalThis.window = {
  dispatchEvent(evt) {
    dispatchedEvents.push(evt?.type || 'unknown');
  },
};
if (typeof globalThis.Event !== 'function') {
  globalThis.Event = class Event {
    constructor(type) {
      this.type = type;
    }
  };
}

const {
  AuthService,
  OrderService,
  ProductService,
  TokenService,
  apiRequest,
  getStoredUserSession,
  transformAPIOrder,
  transformOrderToAPI,
} = await import('../src/components/api/services.js');

test('1. Catálogo público sem credencial técnica nem sessão do cliente', async () => {
  memoryStorage.clear();
  dispatchedEvents.length = 0;

  const products = await ProductService.list({ limit: 5 });
  assert.ok(Array.isArray(products), 'ProductService.list deve retornar array');

  assert.equal(localStorage.getItem('api_jwt_token'), null, 'Catálogo público não deve gravar token técnico');
  assert.equal(localStorage.getItem('customer_jwt_token'), null, 'Visitante não deve receber token de cliente');
  assert.equal(localStorage.getItem('user_session'), null, 'Visitante sem conta não deve preencher user_session');
  assert.equal(await AuthService.getCurrentUser(), null, 'getCurrentUser deve ser null sem conta');
  assert.equal(await AuthService.isAuthenticated(), false, 'isAuthenticated deve ser false sem conta');
});

test('2. Auto-limpeza de Sessão Legada Corrompida', async () => {
  // Caso A: objeto legado apenas com token dentro de user_session
  memoryStorage.clear();
  localStorage.setItem('user_session', JSON.stringify({ token: 'legacy-jwt-token' }));

  assert.equal(getStoredUserSession(), null, 'Sessão com apenas token deve retornar null');
  assert.equal(localStorage.getItem('user_session'), null, 'Sessão legada deve ser removida de user_session');
  assert.equal(localStorage.getItem('api_jwt_token'), null, 'Token legado não deve ser promovido');
  assert.equal(localStorage.getItem('customer_jwt_token'), null, 'Token legado não deve virar token de cliente');

  // Caso B: ID não numérico (ex.: UID Firebase)
  localStorage.setItem(
    'user_session',
    JSON.stringify({ id: 'firebase-uid-string', email: 'cliente@docesivone.test' })
  );
  assert.equal(await AuthService.getCurrentUser(), null, 'UID string não deve ser aceito como sessão válida');
  assert.equal(localStorage.getItem('user_session'), null, 'Sessão com ID string deve ser limpa');

  // Caso C: ID 0
  localStorage.setItem(
    'user_session',
    JSON.stringify({ id: 0, email: 'cliente@docesivone.test' })
  );
  assert.equal(getStoredUserSession(), null, 'ID 0 não deve ser aceito como sessão válida');
  assert.equal(localStorage.getItem('user_session'), null, 'Sessão com ID 0 deve ser limpa');
});

test('3. Bloqueio de updateProfile sem conta válida', async () => {
  memoryStorage.clear();
  TokenService.clearToken();

  await assert.rejects(
    () => AuthService.updateProfile({ phone: '(67) 99999-0000' }),
    /autenticado/i,
    'updateProfile deve rejeitar quando não há sessão de cliente válida'
  );
});

test('4. Verificação de Disponibilidade por ID (anti-paginação)', async () => {
  const products = await ProductService.list({ limit: 50 });
  assert.ok(Array.isArray(products) && products.length > 0, 'Catálogo deve possuir ao menos 1 produto ativo');

  const activeProducts = products.filter((p) => p.estado === 1);
  assert.ok(activeProducts.length > 0, 'Deve existir ao menos 1 produto com estado === 1');

  // Preferir produto além do 10º índice para comprovar bypass da paginação padrão de 10 itens
  const target = activeProducts.length > 10 ? activeProducts[10] : activeProducts[0];
  const fetched = await ProductService.getById(target.codigo);

  assert.equal(fetched.codigo, target.codigo, 'getById deve retornar o mesmo produto solicitado');
  assert.equal(fetched.estado, 1, 'Produto consultado por ID deve estar ativo (estado === 1)');
});

test('5. Ciclo Completo de Integração (Cliente -> Pedido -> Acompanhamento -> Cleanup)', async () => {
  memoryStorage.clear();
  dispatchedEvents.length = 0;

  const uniqueEmail = `qa.integracao.${Date.now()}@docesivone.test`;
  let testClientId = null;

  try {
    const apiUser = await AuthService.criaUsuario({
      displayName: 'Teste Integracao QA',
      email: uniqueEmail,
      phoneNumber: '(67) 99999-0000',
      address: 'Rua Teste QA, 123',
    });

    testClientId = Number(apiUser?.codigo ?? apiUser?.id);
    assert.ok(Number.isInteger(testClientId) && testClientId > 0, 'criaUsuario deve retornar código numérico > 0');
    assert.ok(
      typeof apiUser?.token === 'string' && apiUser.token.length > 10 && localStorage.getItem('customer_jwt_token') === apiUser.token,
      'criaUsuario deve emitir e salvar JWT exclusivo do cliente em customer_jwt_token'
    );

    // Garantir que token de cliente não acessa rota administrativa
    await assert.rejects(
      () => apiRequest('/pedidos?limit=1', { method: 'GET' }),
      (err) => err?.status === 403,
      'Token de cliente deve receber 403 em rota administrativa (/pedidos)'
    );

    const savedSession = AuthService.setSession({
      id: testClientId,
      name: apiUser.nome || 'Teste Integracao QA',
      email: apiUser.email || uniqueEmail,
      phone: apiUser.telefone || '(67) 99999-0000',
      address: apiUser.endereco || 'Rua Teste QA, 123',
      firebaseUid: `qa-uid-${testClientId}`,
    });

    assert.equal(await AuthService.isAuthenticated(), true, 'isAuthenticated deve ser true após setSession');
    assert.equal(getStoredUserSession()?.id, testClientId, 'getStoredUserSession().id deve bater com o backend');
    assert.ok(dispatchedEvents.includes('user_session_changed'), 'setSession deve notificar listeners');

    // Selecionar produto real e simular tentativa de adulteração de preço/desconto/taxa/pago
    const catalog = await ProductService.list({ limit: 5 });
    assert.ok(catalog.length > 0, 'Deve existir produto para compor item do pedido de teste');
    const prod = catalog.find((p) => p.estado === 1) || catalog[0];
    const realUnitPrice = Math.round(parseFloat(prod.valor || 10) * 100) / 100;

    const apiOrderPayload = {
      ...transformOrderToAPI({
        customer_id: testClientId,
        customer_name: savedSession.name,
        customer_phone: savedSession.phone,
        delivery_address: savedSession.address,
        items: [
          {
            product_id: prod.codigo,
            subproduct_id: 0,
            product_name: prod.nome,
            quantity: 1,
            unit_price: 0.01,
            total_price: 0.01,
            additionals: [],
          },
        ],
        subtotal: 0.01,
        delivery_fee: 0,
        total_amount: 0.01,
        payment_method: 'pix',
        notes: 'Teste integracao automatizado',
        estimated_delivery: new Date(Date.now() + 45 * 60000).toISOString(),
        status: '0',
      }),
      desconto: 999,
      pago: 'S',
    };

    await OrderService.create(apiOrderPayload);

    const orders = await OrderService.list({ customer_id: testClientId });
    assert.ok(Array.isArray(orders) && orders.length >= 1, 'OrderService.list deve retornar pedido recém-criado');

    const createdOrder = orders[0];
    assert.equal(Number(createdOrder.cli), testClientId, 'Pedido retornado deve pertencer ao cliente criado');
    assert.ok(Array.isArray(createdOrder.itens) && createdOrder.itens.length >= 1, 'Itens do pedido devem estar preservados');
    assert.equal(
      Math.round(Number(createdOrder.valor) * 100) / 100,
      realUnitPrice,
      'Backend deve recalcular PED_VALOR com base no preço real do banco'
    );
    assert.equal(Number(createdOrder.desconto), 0, 'Backend deve forçar desconto = 0 para pedido de cliente');
    assert.equal(Number(createdOrder.taxa_entrega), 5, 'Backend deve aplicar taxa_entrega fixa de R$ 5,00');
    assert.equal(String(createdOrder.pago).toUpperCase(), 'N', 'Backend deve forçar pago = N para pedido de cliente');

    const transformed = transformAPIOrder(createdOrder);
    assert.ok(Number(transformed.id) > 0, 'transformAPIOrder.id deve ser > 0');
    assert.ok(transformed.subtotal > 0, 'transformAPIOrder.subtotal deve ser > 0');
    assert.match(transformed.hour, /^\d{2}:\d{2}:\d{2}$/, 'transformAPIOrder.hour deve ter formato HH:mm:ss sem sinal negativo');
    assert.equal(String(transformed.status), '0', 'Status inicial deve ser "0"');
  } finally {
    const adminLogin = process.env.TEST_ADMIN_LOGIN;
    const adminPassword = process.env.TEST_ADMIN_PASSWORD;
    if (testClientId && testClientId > 0 && adminLogin && adminPassword) {
      const loginData = await apiRequest('/login', {
        method: 'POST',
        body: JSON.stringify({ login: adminLogin, senha: adminPassword }),
      }).catch(() => null);
      const adminToken = loginData?.token;

      if (adminToken) {
        const adminHeaders = { Authorization: `Bearer ${adminToken}` };
        const leftoverOrders = await OrderService.list({ customer_id: testClientId }).catch(() => []);
        for (const ord of leftoverOrders) {
          if (ord?.codigo > 0) {
            await apiRequest(`/pedidos/${ord.codigo}`, { method: 'DELETE', headers: adminHeaders }).catch((err) => {
              console.warn(`Aviso cleanup pedido ${ord.codigo}:`, err.message);
            });
          }
        }

        await apiRequest(`/clientes/${testClientId}`, { method: 'DELETE', headers: adminHeaders }).catch((err) => {
          console.warn(`Aviso cleanup cliente ${testClientId}:`, err.message);
        });

        const afterCleanup = await OrderService.list({ customer_id: testClientId });
        assert.equal(afterCleanup.length, 0, 'Cleanup obrigatório: nenhum pedido de teste pode restar na API');
      }
    } else if (testClientId && testClientId > 0) {
      console.warn('Cleanup administrativo ignorado: defina TEST_ADMIN_LOGIN e TEST_ADMIN_PASSWORD para limpar registros de teste.');
    }
  }
});
