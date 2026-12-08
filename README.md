# Doces-Ivone

**Doces Ivone — Confeitaria & Sobremesas Artesanais**: aplicação web de cardápio digital, pedidos online e painel administrativo unificado, conectada a uma API REST em Delphi (Horse) com banco Firebird.

- **Repositório:** https://github.com/sigeportal/doces-ivone

## Estrutura do Repositório

- `Frontend/` — Aplicação web React + Vite + Tailwind CSS (catálogo do cliente, carrinho, acompanhamento de pedidos, autenticação Firebase e painel administrativo em `/admin`).
- `backend/` — API REST em Delphi (`backend.dpr`) utilizando Horse, DataSet-Serialize, PortalORM, JWT e GBSwagger, preparada para execução em console ou container Docker (`backend/dist/Dockerfile` / Google Cloud Run).
- `docs/` — Materiais visuais e assets de apoio do projeto.
- `PERSONAS.md` — Mapa arquitetural, contratos de integração e diretrizes das camadas do projeto.

## Executando o Frontend localmente

```bash
cd Frontend
npm install
npm run dev
```

Para gerar o build de produção:

```bash
cd Frontend
npm run build
```

Configure as variáveis de ambiente copiando `Frontend/.env.example` para `Frontend/.env`.

## Deploy

O deploy automático do Frontend para o Firebase Hosting é realizado pelo workflow `.github/workflows/frontend-deploy.yml` a cada push na branch `main` (quando houver alterações em `Frontend/**`).
