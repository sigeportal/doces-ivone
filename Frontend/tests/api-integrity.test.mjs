import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const API_BASE = (process.env.VITE_API_URL || 'http://localhost:9000/v1').replace(/\/$/, '');
const ADMIN_LOGIN = process.env.TEST_ADMIN_LOGIN || 'ADM';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || '3694';

async function apiFetch(endpoint, options = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, text, json };
}

async function getAdminHeaders() {
  const loginRes = await apiFetch('/login', {
    method: 'POST',
    body: JSON.stringify({ login: ADMIN_LOGIN, senha: ADMIN_PASSWORD }),
  });
  assert.equal(loginRes.status, 200, `Falha no login admin: ${loginRes.status} ${loginRes.text}`);
  assert.ok(loginRes.json?.token, 'Login admin deve retornar JWT');
  return { Authorization: `Bearer ${loginRes.json.token}` };
}

function walkSourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSourceFiles(full));
    else if (/\.(js|jsx|ts|tsx)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

test('1. Autenticação, catálogo público e isolamento de papéis JWT', async () => {
  const publicEndpoints = [
    '/produtos?limit=5',
    '/categorias?limit=5',
    '/adicionais?limit=5',
    '/subprodutos/produtos/1',
    '/horarioFuncionamento',
  ];
  for (const ep of publicEndpoints) {
    const r = await apiFetch(ep);
    assert.equal(r.status, 200, `Rota pública ${ep} deveria responder 200, retornou ${r.status}`);
  }

  const protectedEndpoints = [
    { path: '/pedidos?limit=1', method: 'GET' },
    { path: '/clientes?limit=1', method: 'GET' },
    { path: '/mesas', method: 'GET' },
    { path: '/pedidos/1/notificar-motoboy', method: 'POST', body: { telefone: '66999999999', mensagem: 'oi' } },
  ];
  for (const ep of protectedEndpoints) {
    const r = await apiFetch(ep.path, {
      method: ep.method,
      body: ep.body ? JSON.stringify(ep.body) : undefined,
    });
    assert.equal(r.status, 401, `Anônimo em ${ep.method} ${ep.path} deveria receber 401, recebeu ${r.status}`);
  }

  const adminHeaders = await getAdminHeaders();
  let createdClientId = null;

  try {
    const email = `qa.api.${Date.now()}@docesivone.test`;
    const cria = await apiFetch('/criaUsuario', {
      method: 'POST',
      body: JSON.stringify({
        nome: 'QA API Auth',
        email,
        telefone: '66999990001',
        endereco: 'Rua Teste API, 10',
      }),
    });
    assert.equal(cria.status, 200, `criaUsuario falhou: ${cria.status} ${cria.text}`);
    createdClientId = Number(cria.json?.codigo ?? cria.json?.id);
    assert.ok(createdClientId > 0, 'criaUsuario deve retornar código numérico');
    assert.ok(typeof cria.json?.token === 'string' && cria.json.token.length > 10, 'criaUsuario deve retornar token JWT de cliente');

    const custHeaders = { Authorization: `Bearer ${cria.json.token}` };

    // Cliente bloqueado em rotas admin e pedidos de terceiros
    assert.equal((await apiFetch('/pedidos?limit=1', { headers: custHeaders })).status, 403);
    assert.equal((await apiFetch('/mesas', { headers: custHeaders })).status, 403);
    assert.equal((await apiFetch('/clientes?limit=1', { headers: custHeaders })).status, 403);
    assert.equal((await apiFetch('/pedidos/cliente/999999', { headers: custHeaders })).status, 403);

    // Cliente acessa próprios pedidos
    assert.equal((await apiFetch(`/pedidos/cliente/${createdClientId}`, { headers: custHeaders })).status, 200);

    // Admin acessa rotas protegidas
    assert.equal((await apiFetch('/pedidos?limit=1', { headers: adminHeaders })).status, 200);
    assert.equal((await apiFetch('/mesas', { headers: adminHeaders })).status, 200);
    assert.equal((await apiFetch('/clientes?limit=1', { headers: adminHeaders })).status, 200);
    assert.equal((await apiFetch('/entregador', { headers: adminHeaders })).status, 200);
  } finally {
    if (createdClientId) {
      await apiFetch(`/clientes/${createdClientId}`, { method: 'DELETE', headers: adminHeaders });
    }
  }
});

test('2. Defesa contra SQL Injection em filtros e nomes de coluna', async () => {
  const adminHeaders = await getAdminHeaders();

  const sqliProd = await apiFetch("/produtos?PRO_NOME=' OR 1=1--");
  assert.equal(sqliProd.status, 200);
  assert.deepEqual(sqliProd.json, []);

  const sqliPed = await apiFetch("/pedidos?PED_CLI_NOME=' OR 1=1--", { headers: adminHeaders });
  assert.equal(sqliPed.status, 200);
  assert.deepEqual(sqliPed.json, []);

  const sqliCli = await apiFetch(`/clientes?CLI_NOME=${encodeURIComponent('%; DROP TABLE PEDIDOS;--')}`, {
    headers: adminHeaders,
  });
  assert.equal(sqliCli.status, 200);
  assert.deepEqual(sqliCli.json, []);

  // Chave de coluna não permitida é ignorada com segurança sem erro SQL
  const badCol = await apiFetch('/produtos?1=1--=x&limit=2');
  assert.equal(badCol.status, 200);
  assert.ok(Array.isArray(badCol.json));
});

test('3. Recálculo server-side, bloqueio de produto inexistente e atomicidade transacional', async () => {
  const adminHeaders = await getAdminHeaders();
  let createdClientId = null;
  let createdOrderId = null;

  try {
    const cria = await apiFetch('/criaUsuario', {
      method: 'POST',
      body: JSON.stringify({
        nome: 'QA API Preco',
        email: `qa.preco.${Date.now()}@docesivone.test`,
        telefone: '66999990002',
        endereco: 'Rua Recalculo, 20',
      }),
    });
    assert.equal(cria.status, 200);
    createdClientId = Number(cria.json.codigo);
    const custHeaders = { Authorization: `Bearer ${cria.json.token}` };

    const prods = (await apiFetch('/produtos?limit=10')).json;
    const activeProd = prods.find((p) => Number(p.estado) === 1 && Number(p.valor) > 0);
    assert.ok(activeProd, 'Deve existir ao menos 1 produto ativo com valor > 0');

    // A) Produto inexistente rejeitado com 400
    const badProdRes = await apiFetch('/pedidos', {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({
        Cli: createdClientId,
        Cli_nome: 'QA API Preco',
        End_entrega: 'Rua Recalculo, 20',
        Itens: [{ Pro: 999999, Nome: 'Inexistente', Quantidade: 1, Valor: 10 }],
      }),
    });
    assert.equal(badProdRes.status, 400, `Produto inexistente deveria retornar 400, retornou ${badProdRes.status}`);

    // B) Tentativa de adulteração de preço, desconto, taxa e pago
    const tamperedRes = await apiFetch('/pedidos', {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({
        Cli: 999999, // ignorado pelo servidor; usa ID do JWT
        Cli_nome: 'QA API Preco',
        End_entrega: 'Rua Recalculo, 20',
        Origem: 'PDV_MESA', // forçado para SITE
        Desconto: 999,
        Taxa_entrega: 0,
        Pago: 'S',
        Vlr_pago: 0.01,
        Valor: 0.01,
        Itens: [{ Pro: activeProd.codigo, Nome: 'Adulterado', Quantidade: 1, Valor: 0.01 }],
      }),
    });
    assert.equal(tamperedRes.status, 201, `Criação de pedido cliente falhou: ${tamperedRes.status} ${tamperedRes.text}`);

    const cliOrders = (await apiFetch(`/pedidos/cliente/${createdClientId}`, { headers: custHeaders })).json;
    assert.ok(Array.isArray(cliOrders) && cliOrders.length === 1);
    const ord = cliOrders[0];
    createdOrderId = ord.codigo;

    assert.equal(Number(ord.cli), createdClientId);
    assert.equal(Math.round(Number(ord.valor) * 100) / 100, Math.round(Number(activeProd.valor) * 100) / 100);
    assert.equal(Number(ord.desconto), 0);
    assert.equal(Number(ord.taxa_entrega), 5);
    assert.equal(String(ord.pago).toUpperCase(), 'N');
    assert.equal(String(ord.origem).toUpperCase(), 'SITE');

    // C) Atomicidade e rollback em falha no 2o item
    const beforeOrders = (await apiFetch('/pedidos?limit=0', { headers: adminHeaders })).json;
    const failTxRes = await apiFetch('/pedidos', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        Cli: createdClientId,
        Cli_nome: 'QA Rollback',
        End_entrega: 'Rua Rollback',
        Origem: 'SITE',
        Valor: Number(activeProd.valor) + 10,
        Itens: [
          { Pro: activeProd.codigo, Nome: activeProd.nome, Quantidade: 1, Valor: Number(activeProd.valor) },
          { Pro: 999999, Nome: 'FK Invalida', Quantidade: 1, Valor: 10 },
        ],
      }),
    });
    assert.equal(failTxRes.status, 500, 'Falha de FK no 2o item deve abortar a transação com 500');
    const afterOrders = (await apiFetch('/pedidos?limit=0', { headers: adminHeaders })).json;
    assert.equal(afterOrders.length, beforeOrders.length, 'Rollback atômico não deve deixar pedido órfão em PEDIDOS');
  } finally {
    if (createdOrderId) {
      await apiFetch(`/pedidos/${createdOrderId}`, { method: 'DELETE', headers: adminHeaders });
    }
    if (createdClientId) {
      await apiFetch(`/clientes/${createdClientId}`, { method: 'DELETE', headers: adminHeaders });
    }
  }
});

test('4. Proxy WhatsApp seguro e zero credenciais hardcoded no Frontend', async () => {
  const srcFiles = walkSourceFiles(path.resolve('src'));
  const badMatches = [];
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (content.includes('portal3694') || content.includes('api-chat.portalsoft')) {
      badMatches.push(path.relative(process.cwd(), file));
    }
  }
  assert.deepEqual(badMatches, [], 'Nenhum arquivo do frontend pode conter token ou URL direta da API de chat');

  const adminHeaders = await getAdminHeaders();
  const orders = (await apiFetch('/pedidos?limit=1', { headers: adminHeaders })).json;
  const existingId = Array.isArray(orders) && orders[0] ? orders[0].codigo : 1;

  assert.equal((await apiFetch(`/pedidos/${existingId}/notificar-motoboy`, { method: 'POST', body: '{}' })).status, 401);
  assert.equal(
    (await apiFetch('/pedidos/999999/notificar-motoboy', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ telefone: '66999999999', mensagem: 'Teste' }),
    })).status,
    404
  );
  assert.equal(
    (await apiFetch(`/pedidos/${existingId}/notificar-motoboy`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ telefone: '66999999999', mensagem: '' }),
    })).status,
    400
  );

  const notifyRes = await apiFetch(`/pedidos/${existingId}/notificar-motoboy`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ telefone: '66999999999', mensagem: 'Pedido pronto QA' }),
  });
  if (notifyRes.status === 503) {
    assert.equal(notifyRes.json?.fallback, true);
  } else {
    assert.ok([200, 502].includes(notifyRes.status), `Status inesperado do proxy WhatsApp: ${notifyRes.status}`);
  }
});

test('5. Paginação por pedidos distintos, lote (pagamentos/adicionais) e filtros Kanban', async () => {
  const adminHeaders = await getAdminHeaders();

  const p1 = (await apiFetch('/pedidos?limit=2&page=1', { headers: adminHeaders })).json;
  const p2 = (await apiFetch('/pedidos?limit=2&page=2', { headers: adminHeaders })).json;
  assert.ok(Array.isArray(p1) && p1.length <= 2);
  assert.ok(Array.isArray(p2));
  const p1Set = new Set(p1.map((o) => o.codigo));
  for (const o of p2) {
    assert.ok(!p1Set.has(o.codigo), `Sobreposição de página detectada no pedido ${o.codigo}`);
  }

  const futureWithoutOpen = (await apiFetch('/pedidos?data_inicio=2099-01-01&limit=0', { headers: adminHeaders })).json;
  assert.equal(futureWithoutOpen.length, 0);

  const futureWithOpen = (
    await apiFetch('/pedidos?data_inicio=2099-01-01&incluir_em_aberto=1&apenas_delivery=1&limit=0', {
      headers: adminHeaders,
    })
  ).json;
  for (const o of futureWithOpen) {
    assert.ok(['0', '1', '2'].includes(String(o.estado || '0').trim()));
    assert.ok(['SITE', 'PDV_DELIVERY', ''].includes(String(o.origem || 'SITE').trim().toUpperCase()));
  }

  // Verificar carregamento em lote de pagamentos + adicionais
  const prods = (await apiFetch('/produtos?limit=5')).json;
  const prod = prods.find((p) => Number(p.estado) === 1 && Number(p.valor) > 0) || prods[0];
  const cats = (await apiFetch('/categorias?limit=1')).json;
  const catCodigo = Array.isArray(cats) && cats[0] ? cats[0].codigo : 1;
  const clis = (await apiFetch('/clientes?limit=1', { headers: adminHeaders })).json;
  const cli = clis[0];
  assert.ok(prod && cli, 'Necessário produto e cliente no banco para validar lote');

  let adi = ((await apiFetch('/adicionais?limit=1')).json || [])[0] || null;
  let createdAdiId = null;
  let createdOrderId = null;

  try {
    if (!adi) {
      const rAdi = await apiFetch('/adicionais', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ nome: 'Adi QA Lote', valor: 2.5, codigoCategoria: catCodigo }),
      });
      assert.equal(rAdi.status, 200);
      adi = rAdi.json;
      createdAdiId = adi.codigo;
    }

    const total = Number(prod.valor) + Number(adi.valor);
    const rOrder = await apiFetch('/pedidos', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        Cli: cli.codigo,
        Cli_nome: cli.nome || 'QA Lote',
        End_entrega: 'Rua Lote, 1',
        Origem: 'SITE',
        Valor: total,
        Vlr_pago: total,
        Pago: 'S',
        Itens: [
          {
            Pro: prod.codigo,
            Nome: prod.nome,
            Quantidade: 1,
            Valor: Number(prod.valor),
            Adicionais: [{ codigo: adi.codigo, quantidade: 1 }],
          },
        ],
        pagamentos: [{ tipo_pgm: 0, valor: total, troco: 0 }],
      }),
    });
    assert.equal(rOrder.status, 201);
    createdOrderId = rOrder.json.codigo;

    const gotList = (await apiFetch(`/pedidos?PED_CODIGO=${createdOrderId}`, { headers: adminHeaders })).json;
    assert.equal(gotList.length, 1);
    assert.equal(gotList[0].pagamentos?.length, 1, 'Pagamento deve vir carregado em lote');
    assert.equal(gotList[0].itens?.[0]?.adicionais?.length, 1, 'Adicional deve vir carregado em lote');

    const byCli = (await apiFetch(`/pedidos/cliente/${cli.codigo}`, { headers: adminHeaders })).json;
    const gotCli = byCli.find((o) => o.codigo === createdOrderId);
    assert.equal(gotCli?.itens?.[0]?.adicionais?.length, 1, 'Adicional deve vir carregado em lote em /pedidos/cliente/:id');
  } finally {
    if (createdOrderId) {
      await apiFetch(`/pedidos/${createdOrderId}`, { method: 'DELETE', headers: adminHeaders });
    }
    if (createdAdiId) {
      await apiFetch(`/adicionais/${createdAdiId}/categorias/${catCodigo}`, { method: 'DELETE', headers: adminHeaders });
      await apiFetch(`/adicionais/${createdAdiId}`, { method: 'DELETE', headers: adminHeaders });
    }
  }
});

test('6. Ciclo completo de Mesas e proteção de concorrência (6 requisições simultâneas)', async () => {
  const adminHeaders = await getAdminHeaders();
  const prods = (await apiFetch('/produtos?limit=5')).json;
  const prod = prods.find((p) => Number(p.estado) === 1) || prods[0];
  assert.ok(prod, 'Necessário produto para testar mesas');

  let mesaCodigo = null;
  let pedCodigo = null;

  try {
    const rMesa = await apiFetch('/mesas', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ nome: 'Mesa QA Integracao' }),
    });
    assert.equal(rMesa.status, 201);
    mesaCodigo = rMesa.json.codigo;

    // 6 lançamentos simultâneos na mesma mesa vazia
    const concurrent = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        apiFetch(`/mesas/${mesaCodigo}/itens`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            cli_nome: 'Mesa Concorrente QA',
            itens: [{ pro: prod.codigo, nome: `Doce Mesa ${i + 1}`, quantidade: 1, valor: 10 }],
          }),
        })
      )
    );

    const pedIds = new Set();
    for (const r of concurrent) {
      assert.equal(r.status, 200, `Requisição concorrente falhou: ${r.status} ${r.text}`);
      pedIds.add(r.json?.pedido?.codigo);
    }
    assert.equal(pedIds.size, 1, 'Requisições simultâneas devem convergir para exatamente 1 conta aberta');
    pedCodigo = [...pedIds][0];

    const conta = (await apiFetch(`/mesas/${mesaCodigo}/conta`, { headers: adminHeaders })).json;
    assert.equal(conta.aberta, true);
    assert.equal(conta.pedido?.itens?.length, 6);
    assert.ok(Math.abs(Number(conta.pedido?.valor) - 60) < 0.01);

    // GET /mesas não pode duplicar a mesa
    const mesas = (await apiFetch('/mesas', { headers: adminHeaders })).json;
    assert.equal(mesas.filter((m) => m.codigo === mesaCodigo).length, 1);

    // Remover 1 item e validar recálculo (60 -> 50)
    const itemToRemove = conta.pedido.itens[0].codigo;
    const remRes = await apiFetch(`/mesas/${mesaCodigo}/itens/${itemToRemove}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    assert.equal(remRes.status, 200);
    assert.equal(remRes.json.pedido?.itens?.length, 5);
    assert.ok(Math.abs(Number(remRes.json.pedido?.valor) - 50) < 0.01);

    // Fechar conta da mesa com desconto 5 -> vlr_pago 45
    const fecharRes = await apiFetch(`/mesas/${mesaCodigo}/fechar`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        desconto: 5,
        pagamentos: [{ tipo_pgm: 0, valor: 45, troco: 0 }],
      }),
    });
    assert.equal(fecharRes.status, 200);
    assert.equal(fecharRes.json.status_ficha, 'F');
    assert.equal(fecharRes.json.estado, '3');
    assert.equal(fecharRes.json.pago, 'S');
    assert.ok(Math.abs(Number(fecharRes.json.vlr_pago) - 45) < 0.01);

    // Mesa volta a ficar livre
    const mesaAfter = (await apiFetch(`/mesas/${mesaCodigo}`, { headers: adminHeaders })).json;
    assert.equal(mesaAfter.estado, 'A');
  } finally {
    if (pedCodigo) {
      await apiFetch(`/pedidos/${pedCodigo}`, { method: 'DELETE', headers: adminHeaders });
    }
    if (mesaCodigo) {
      await apiFetch(`/mesas/${mesaCodigo}`, { method: 'DELETE', headers: adminHeaders });
    }
  }
});
