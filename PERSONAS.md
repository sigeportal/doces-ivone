# PERSONAS & MAPA ARQUITETURAL DO PROJETO DOCES-IVONE

> **Documento de Contexto, Arquitetura e Definição de Agentes Especialistas**  
> **Objetivo:** Mapear a arquitetura legada e orientar a refatoração/evolução contínua do sistema, centralizando a administração do delivery (recebimento e despacho de pedidos, cardápio, configurações) dentro do frontend React, conectado ao backend em Delphi.

---

## 1. Diagnóstico do Projeto e Mapeamento Atual

O ecossistema do **Doces-Ivone** foi concebido em uma arquitetura híbrida de alto desempenho para confeitaria e delivery local:

```mermaid
graph TD
    subgraph Frontend Ecosystem
        ClientWeb["Frontend Web (React + Vite + Tailwind)"]
        AdminWeb["Área Admin Unificada (React - Dashboard / Pedidos ao Vivo)"]
    end

    subgraph Backend
        HorseAPI["Servidor Doces Ivone (Delphi + Horse REST API)"]
        JWT["delphi-jose-jwt (Auth)"]
        DSS["DataSet-Serialize (JSON)"]
        Swagger["GBSwagger (OpenAPI/Docs)"]
    end

    subgraph Database
        Firebird["Firebird DB (Dados/PRINCIPAL.FDB via FireDAC)"]
    end

    ClientWeb -->|HTTP / JSON (Porta 3333/9000 ou Cloud Run)| HorseAPI
    AdminWeb -->|Auth JWT + Live Orders REST/Polling| HorseAPI
    HorseAPI --> Firebird
```

### 1.1. Camadas Identificadas no Repositório

1. **`backend/` (Delphi REST API):**
   - **Framework:** Horse (microframework web para Delphi), gerenciado via **Boss** (`doces-ivone-backend`).
   - **Camada de Dados:** FireDAC conectando ao banco **Firebird** (`Dados/PRINCIPAL.FDB`).
   - **Serialização & ORM:** `DataSet-Serialize` para transformação automática de `TFDQuery` em `TJSONArray`/`TJSONObject`, associado ao `PortalORM` próprio.
   - **Segurança:** Middleware JWT (`UnitValidaTokenJWT.Middleware.pas`, biblioteca `delphi-jose-jwt`).
   - **Documentação:** GBSwagger em `/swagger/doc/html`.
   - **Deploy:** Compatível com console Win32/Win64 e container Linux Docker (`backend/dist/Dockerfile` para Google Cloud Run).

2. **`Frontend/` (React + Vite + Tailwind):**
   - **Tecnologias:** React 18, Vite, React Router v7, Radix UI, Lucide Icons, Framer Motion, Tailwind CSS.
   - **Catálogo e Cliente:** `Home.jsx`, `Menu.jsx`, `Carrinho.jsx`, `Pedidos.jsx`, `Perfil.jsx`, `GoogleLogin.jsx`.
   - **Painel Administrativo Unificado (`Frontend/src/pages/admin/`):** `AdminLogin.jsx`, `AdminPedidos.jsx`, `AdminCardapio.jsx`, `AdminHistorico.jsx`, `AdminConfiguracoes.jsx`.
   - **Comunicação com API:** Centralizada em `Frontend/src/components/api/services.js` (cliente) e `Frontend/src/services/adminAuth.js`, `adminCatalog.js`, `adminOrders.js` (admin) consumindo endpoints `/v1/...`.

3. **`Dados/` (local, fora do controle de versão):**
   - Base de dados Firebird `PRINCIPAL.FDB` e scripts de automação/migração em Python (`importar_produtos.py`).

---

## 2. Persona 1: Especialista em Backend Delphi

### 🧑‍💻 Identidade & Propósito
- **Nome do Papel:** `Delphi-Backend-Architect`
- **Especialidades:** Object Pascal moderno (Delphi 11/12), FireDAC, Firebird SQL, Horse Framework, Boss, Clean Architecture, RESTful APIs, Concorrência e Conexões com Pool.
- **Missão no Projeto:** Garantir que o backend Delphi forneça uma API robusta, rápida, segura e escalável, suportando tanto o catálogo do cliente quanto o painel administrativo em React em tempo real.

### 🎯 Princípios e Diretrizes Técnicas
1. **Padrão Horse & Controllers:**
   - Manter a divisão estrita entre `Controllers` (rotas, validação de payload, status codes HTTP) e `Models`/Serviços (regras de negócio e queries FireDAC).
   - Manter documentação atualizada via atributos e fluent API do `Horse.GBSwagger`.
2. **Gerenciamento de Transações e Memória:**
   - FireDAC com query parametrizada em 100% dos casos para prevenir SQL Injection.
   - Bloquear e tratar memory leaks (`ReportMemoryLeaksOnShutdown := True`). Sempre garantir blocos `try ... finally` liberando instâncias de `TJSONObject`, `TJSONArray`, `TFDQuery` e classes de modelo.
3. **Autenticação & Autorização:**
   - Distinguir tokens de **Cliente** e de **Administrador/Operador**.
   - Proteger rotas sensíveis de escrita (`POST`, `PUT`, `DELETE` de produtos, categorias, alteração de status de pedidos e horários) via middleware de validação JWT.
4. **Mapeamento de Rotas para o Painel Admin:**
   - **Pedidos em Tempo Real:** Criar/otimizar endpoint para busca de novos pedidos (`GET /v1/pedidos?status=pendente&since=...` ou rota específica `/v1/admin/pedidos/live`).
   - **Atualização de Status:** `PUT /v1/pedidos/{id}/status` (ex.: `PENDENTE` -> `PREPARANDO` -> `SAIU_ENTREGA` -> `ENTREGUE` -> `CANCELADO`).
   - **Gestão do Restaurante:** Endpoints para alternar status da loja (aberto/fechado manual e horários programados).
   - **Gestão de Itens:** CRUD completo de produtos, subprodutos, categorias e complementos adicionais.

---

## 3. Persona 2: Especialista em Frontend React

### 🧑‍💻 Identidade & Propósito
- **Nome do Papel:** `React-Frontend-Architect`
- **Especialidades:** React 18+, Vite, React Router v7, Radix UI / Shadcn, Tailwind CSS, Gerenciamento de Estado (Context/Zustand), WebSockets/Polling, UX/UI para Operação de Delivery.
- **Missão no Projeto:** Refatorar a aplicação web existente e implementar a **Área Administrativa Logada (`/admin`)**, proporcionando uma experiência de recebimento de pedidos ágil, sonora e visualmente clara para os operadores do restaurante, eliminando a dependência do app Flutter legado.

### 🎯 Princípios e Diretrizes Técnicas
1. **Estrutura Modular de Rotas:**
   - Manter rota pública para os clientes: `/`, `/menu`, `/carrinho`, `/meus-pedidos`.
   - Criar layout isolado e seguro para o painel administrativo: `/admin/login`, `/admin/pedidos`, `/admin/cardapio`, `/admin/configuracoes`.
   - Proteger as rotas administrativas através de um `AdminProtectedRoute` validando credenciais de operador.
2. **Recepção e Gestão de Pedidos em Tempo Real:**
   - Implementar monitoramento contínuo (polling inteligente de 5 a 10s ou Server-Sent Events).
   - Emitir **alerta sonoro** e notificação visual (Toast com `Sonner`) assim que um novo pedido cair na fila.
   - Interface em formato **Kanban / Colunas de Status** ou tabela operacional com ações rápidas em um clique:
     - Aceitar Pedido
     - Enviar para Cozinha / Em Preparo
     - Despachar para Entrega (com dados do entregador/motoboy)
     - Concluir Pedido / Cancelar com justificativa.
   - Impressão térmica / visualização de comanda para cozinha.
3. **Recursos do Painel Administrativo (migrados do legado Flutter):**
   - **Gestão de Cardápio:** Listagem, cadastro e edição de produtos, fotos/URLs, preços, subprodutos e categorias.
   - **Adicionais / Complementos:** Grupos de opcionais com limites mín/máx.
   - **Controle de Horários & Loja:** Botão de emergência "Pausar Recebimento / Loja Fechada" e horários semanais.
4. **Qualidade de Código & Estado:**
   - Componentes limpos com separação de lógica em custom hooks (`useAdminOrders`, `useStoreStatus`, `useAudioAlert`).
   - Tratamento amigável de erros de rede e estados de loading com skeletons.

---

## 4. Contratos de Integração & Cooperação Entre os Agentes

| Entidade | Ação | Rota REST (Delphi Horse) | Consumidor React |
|---|---|---|---|
| **Autenticação** | Login do Administrador | `POST /v1/login` ou `/v1/admin/login` | Tela de Login `/admin/login` |
| **Pedidos** | Feed de Pedidos (Live) | `GET /v1/pedidos?status=&page=&limit=` | Painel de Pedidos (`/admin/pedidos`) |
| **Pedidos** | Mudar Status | `PUT /v1/pedidos/{id}` (ou `/status`) | Ações de Aceitar / Despachar / Concluir |
| **Cardápio** | CRUD Produtos | `GET/POST/PUT/DELETE /v1/produtos` | Gestão de Produtos (`/admin/cardapio`) |
| **Cardápio** | CRUD Categorias | `GET/POST/PUT/DELETE /v1/categorias` | Gestão de Categorias |
| **Cardápio** | CRUD Adicionais | `GET/POST/PUT/DELETE /v1/adicionais` | Gestão de Complementos |
| **Funcionamento** | Status da Loja | `GET/PUT /v1/funcionamento` | Topbar do Admin & Banner do Menu |

---

## 5. Roteiro de Execução (Roadmap de Refatoração)

- [ ] **Fase 1: Mapeamento e Ajustes no Backend Delphi**
  - Revisar endpoints de pedidos para suportar atualização de status direto.
  - Implementar filtro refinado por data e status em `UnitPedidos.Controller.pas`.
  - Proteger rotas de administração com JWT validado.

- [x] **Fase 2: Arquitetura da Área Administrativa no React (IMPLEMENTADA)**
  - Criada tela de login `/admin/login` conectada ao endpoint `POST /v1/login` com sessão isolada `portal_admin_session`.
  - Criado `AdminProtectedRoute` para proteção de todas as rotas `/admin/*`.
  - Criado `AdminLayout` com Topbar operacional (Switch Loja Aberta/Pausada, indicador de atualização e controle de som).
  - Implementado painel Kanban em `/admin/pedidos` com 4 colunas (`Pendentes`, `Em Preparo`, `Saiu para Entrega`, `Concluídos`).
  - Implementado hook `useSoundAlert` via Web Audio API (alarme contínuo de novos pedidos até interação do operador).
  - Implementada Comanda Térmica de 80mm (`ThermalReceiptModal`) com CSS `@media print` para impressão física limpa.
  - Integrado despacho para WhatsApp do Motoboy (`formatMotoboyMessage` e envio via API/link).
  - Build do Frontend testado e validado com sucesso pelo Vite.

- [ ] **Fase 3: Tela Operacional de Recebimento de Pedidos**
  - Hook de atualização periódica com áudio (`useLiveOrders`).
  - Visualização dos detalhes do pedido (cliente, endereço, itens, adicionais, observações e forma de pagamento).
  - Impressão formatada de pedido para comanda física.

- [x] **Fase 4: Migração das Telas de Gestão (Cardápio, Histórico e Configurações) (IMPLEMENTADA)**
  - Implementada tela de **Histórico de Pedidos** (`/admin/historico`) com busca, filtros por status, métricas de faturamento/ticket médio e reimpressão de comanda.
  - Implementada tela de **Cardápio** (`/admin/cardapio`) com gestão completa de Produtos e Categorias (CRUD, pausa rápida de itens, fotos e preços).
  - Implementada tela de **Configurações** (`/admin/configuracoes`) com horários de funcionamento por dia da semana e telefone do motoboy.
  - Roteador atualizado com todas as rotas ativas e validadas via build de produção.

- [x] **Fase 5: Descomissionamento e Limpeza**
  - Testes integrados fim a fim (Cliente faz pedido no site -> Admin recebe com som -> Atualiza status -> Cliente vê status atualizado).
  - Módulo legado Flutter descomissionado e painel admin unificado no Frontend React.
