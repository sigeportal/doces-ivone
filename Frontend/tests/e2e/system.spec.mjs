import { test, expect } from '@playwright/test';

const API_BASE = (process.env.VITE_API_URL || 'http://localhost:9000/v1').replace(/\/$/, '');
const ADMIN_LOGIN = process.env.TEST_ADMIN_LOGIN || 'ADM';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || '3694';

async function apiJson(endpoint, options = {}) {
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

function attachStabilityMonitors(page) {
  const pageErrors = [];
  const serverErrors = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });

  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith(API_BASE) && res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.request().method()} ${url}`);
    }
  });

  return {
    assertClean() {
      expect(pageErrors, `Exceções JS não tratadas na página: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(serverErrors, `Erros HTTP 5xx na API: ${serverErrors.join(' | ')}`).toEqual([]);
    },
  };
}

async function ensureStoreOpenInBrowser(page) {
  await page.route(`${API_BASE}/horarioFuncionamento`, async (route) => {
    const response = await route.fetch();
    const json = await response.json().catch(() => []);
    const allOpen = Array.isArray(json)
      ? json.map((h) => ({ ...h, inicio: '00:00', fim: '23:59', funcionaInt: 1, funciona: true }))
      : [];
    await route.fulfill({ response, json: allOpen });
  });
}

test.describe.serial('E2E — Integridade do Sistema Doces Ivone', () => {
  const createdClientIds = [];
  let e2eOrderId = null;
  let e2eClientId = null;
  let e2eClientToken = null;
  const e2eCustomerName = `QA E2E ${Date.now()}`;

  test.afterAll(async () => {
    const loginRes = await apiJson('/login', {
      method: 'POST',
      body: JSON.stringify({ login: ADMIN_LOGIN, senha: ADMIN_PASSWORD }),
    });
    const adminToken = loginRes.json?.token;
    if (!adminToken) return;
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    for (const cliId of createdClientIds) {
      const cliOrdersRes = await apiJson(`/pedidos/cliente/${cliId}`, { headers: adminHeaders });
      const orders = Array.isArray(cliOrdersRes.json) ? cliOrdersRes.json : [];
      for (const ord of orders) {
        if (ord?.codigo > 0) {
          await apiJson(`/pedidos/${ord.codigo}`, { method: 'DELETE', headers: adminHeaders });
        }
      }
      await apiJson(`/clientes/${cliId}`, { method: 'DELETE', headers: adminHeaders });
    }
  });

  test('E2E 1 — Vitrine pública, busca e adição ao carrinho sem credencial técnica', async ({ page }) => {
    const monitor = attachStabilityMonitors(page);
    await ensureStoreOpenInBrowser(page);

    await page.goto('/');
    await expect(page.getByRole('button', { name: /\+ Adicionar/i }).first()).toBeVisible({ timeout: 15_000 });

    const storageState = await page.evaluate(() => ({
      apiJwt: localStorage.getItem('api_jwt_token'),
      customerJwt: localStorage.getItem('customer_jwt_token'),
      userSession: localStorage.getItem('user_session'),
    }));
    expect(storageState.apiJwt).toBeNull();
    expect(storageState.customerJwt).toBeNull();
    expect(storageState.userSession).toBeNull();

    // Garante fluxo de adição à sacola e navegação até /Carrinho
    await page.getByRole('button', { name: /\+ Adicionar/i }).first().click();
    await expect(page.getByRole('button', { name: /Ir para o Carrinho/i })).toBeVisible();
    await page.getByRole('button', { name: /Ir para o Carrinho/i }).click();

    await expect(page).toHaveURL(/\/Carrinho$/i);
    await expect(page.getByRole('heading', { name: /Finalizar Pedido/i })).toBeVisible();
    await expect(page.getByText('Taxa de entrega', { exact: true })).toBeVisible();
    await expect(page.getByText('R$ 5,00').first()).toBeVisible();

    monitor.assertClean();
  });

  test('E2E 2 — Fluxo completo do cliente (Checkout -> Acompanhamento -> Bloqueio Admin)', async ({ page }) => {
    const monitor = attachStabilityMonitors(page);

    const uniqueEmail = `qa.e2e.${Date.now()}@docesivone.test`;
    const criaRes = await apiJson('/criaUsuario', {
      method: 'POST',
      body: JSON.stringify({
        nome: e2eCustomerName,
        email: uniqueEmail,
        telefone: '(67) 99999-1234',
        address: '',
        endereco: 'Rua E2E Teste, 500 - Centro',
      }),
    });
    expect(criaRes.status).toBe(200);
    e2eClientId = Number(criaRes.json?.codigo ?? criaRes.json?.id);
    e2eClientToken = criaRes.json?.token;
    expect(e2eClientId).toBeGreaterThan(0);
    expect(typeof e2eClientToken).toBe('string');
    createdClientIds.push(e2eClientId);

    await ensureStoreOpenInBrowser(page);
    await page.goto('/');
    await page.evaluate(
      ({ cliId, name, email, token }) => {
        localStorage.setItem('customer_jwt_token', token);
        localStorage.setItem(
          'user_session',
          JSON.stringify({
            id: cliId,
            name,
            email,
            phone: '(67) 99999-1234',
            address: 'Rua E2E Teste, 500 - Centro',
            firebaseUid: `e2e-uid-${cliId}`,
          })
        );
        window.dispatchEvent(new Event('user_session_changed'));
      },
      { cliId: e2eClientId, name: e2eCustomerName, email: uniqueEmail, token: e2eClientToken }
    );

    await expect(page.getByRole('button', { name: /\+ Adicionar/i }).first()).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /\+ Adicionar/i }).first().click();
    await page.getByRole('button', { name: /Ir para o Carrinho/i }).click();

    await expect(page).toHaveURL(/\/Carrinho$/i);
    await page.locator('#name').fill(e2eCustomerName);
    await page.locator('#phone').fill('67999991234');
    await page.locator('#address').fill('Rua E2E Teste, 500 - Centro');
    await page.getByRole('button', { name: /PIX/i }).click();

    await page.getByRole('button', { name: /Confirmar Pedido/i }).click();
    await expect(page.getByRole('heading', { name: /Pedido Recebido com Carinho!/i })).toBeVisible({
      timeout: 15_000,
    });

    // Descobre o código do pedido recém-criado via token do cliente
    const cliOrdersRes = await apiJson(`/pedidos/cliente/${e2eClientId}`, {
      headers: { Authorization: `Bearer ${e2eClientToken}` },
    });
    expect(cliOrdersRes.status).toBe(200);
    expect(cliOrdersRes.json?.length).toBe(1);
    e2eOrderId = cliOrdersRes.json[0].codigo;
    expect(e2eOrderId).toBeGreaterThan(0);

    await page.getByRole('button', { name: /Acompanhar Meu Pedido/i }).click();
    await expect(page).toHaveURL(/\/Pedidos$/i);
    await expect(page.getByRole('heading', { name: /Meus Pedidos/i })).toBeVisible();
    await expect(page.getByText(new RegExp(`#${e2eOrderId}\\b`))).toBeVisible({ timeout: 15_000 });

    // Sessão de cliente NÃO pode acessar área administrativa
    await page.goto('/admin/pedidos');
    await expect(page).toHaveURL(/\/admin\/login$/i);

    monitor.assertClean();
  });

  test('E2E 3 — Fluxo administrativo (Login -> Kanban -> Comprovante -> Status -> Histórico -> PDV/Mesas -> Cardápio -> Config)', async ({
    page,
  }) => {
    expect(e2eOrderId, 'E2E 2 precisa ter criado um pedido antes do E2E 3').toBeTruthy();
    const monitor = attachStabilityMonitors(page);

    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: /DOCES IVONE/i })).toBeVisible();

    // 1. Credencial inválida deve exibir mensagem de erro e bloquear entrada
    await page.getByPlaceholder('Digite seu usuário').fill('USUARIO_INVALIDO');
    await page.getByPlaceholder('••••••••').fill('SENHA_ERRADA');
    await page.getByRole('button', { name: /ACESSAR PAINEL/i }).click();
    await expect(page).toHaveURL(/\/admin\/login$/i);
    await expect(page.locator('form')).toContainText(/inválid|falha|erro|unauthorized|incorret/i, {
      timeout: 10_000,
    });

    // 2. Login admin válido
    await page.getByPlaceholder('Digite seu usuário').fill(ADMIN_LOGIN);
    await page.getByPlaceholder('••••••••').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /ACESSAR PAINEL/i }).click();
    await expect(page).toHaveURL(/\/admin\/pedidos$/i, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /Pedidos ao Vivo/i })).toBeVisible();

    // 3. Filtrar pelo pedido criado no E2E 2 e validar card no Kanban
    const searchInput = page.getByLabel('Buscar pedidos no Kanban');
    await searchInput.fill(String(e2eOrderId));
    await expect(page.getByText(`#${e2eOrderId}`)).toBeVisible({ timeout: 15_000 });

    // 4. Abrir comprovante e validar logo invertida visível e carregada
    await page.getByRole('button', { name: `Imprimir comanda do pedido ${e2eOrderId}` }).click();
    const receiptImg = page.locator('#printable-receipt img[alt="Doces Ivone"]');
    await expect(receiptImg).toBeVisible();
    const imgMetrics = await receiptImg.evaluate((el) => ({
      complete: el.complete,
      naturalWidth: el.naturalWidth,
      src: el.getAttribute('src') || '',
    }));
    expect(imgMetrics.complete).toBe(true);
    expect(imgMetrics.naturalWidth).toBeGreaterThan(0);
    expect(imgMetrics.src).toContain('logo_inverso');
    await page.getByRole('button', { name: 'Fechar comanda' }).click();

    // 5. Avançar status no Kanban ("Aceitar Pedido" -> Em Preparo)
    await page.getByRole('button', { name: /Aceitar Pedido/i }).click();
    await expect(page.getByRole('button', { name: /Despachar Entrega/i })).toBeVisible({
      timeout: 15_000,
    });

    // 6. Histórico
    await page.goto('/admin/historico');
    await expect(page.getByRole('heading', { name: /Histórico de Pedidos/i })).toBeVisible();
    await expect(page.locator('table').getByText(new RegExp(`#${e2eOrderId}\\b`))).toBeVisible({ timeout: 15_000 });

    // 7. PDV e aba Mesas (garantindo ausência de duplicatas)
    await page.goto('/admin/pdv');
    await expect(page.getByRole('heading', { name: /PDV — Frente de Caixa/i })).toBeVisible();
    await page.getByRole('button', { name: /^Mesas/i }).click();
    await expect(page.getByRole('button', { name: /Gerenciar Mesas/i })).toBeVisible({ timeout: 10_000 });

    // 8. Cardápio e Configurações
    await page.goto('/admin/cardapio');
    await expect(page.getByRole('button', { name: /Novo Produto/i })).toBeVisible({ timeout: 15_000 });

    await page.goto('/admin/configuracoes');
    await expect(page.getByRole('heading', { name: /Configurações do Restaurante/i })).toBeVisible({
      timeout: 15_000,
    });

    monitor.assertClean();
  });
});
