# Arquitetura, Fluxos de Negócio e Schema do Banco de Dados — Servidor PDV

Este documento consolida o funcionamento completo do servidor PDV (**Delphi + Horse + FireDAC + Firebird**), cobrindo o esquema de **mesas/comandas/fichas**, o **método de faturamento e vendas**, **baixa de estoque e fichas técnicas**, **fluxo de caixa/despesas**, **importação de NFC-e** e o **schema detalhado de tabelas e campos** utilizados no projeto.

---

## 1. Visão Geral da Arquitetura

- **Stack**: Delphi, framework web **Horse** (com Swagger via `Horse.GBSwagger`, serialização via `DataSet.Serialize` / `REST.Json`), acesso a dados via **FireDAC** e ORM próprio (`TTabela` / `UnitPortalORM`).
- **Banco de Dados**: Firebird (`PRINCIPAL.FDB` configurado via `.ini` em `Shared/UnitConstants.pas`), usando **Generators** (`GEN_ID(..., 1)`) para geração de IDs.
- **Entrypoints**:
  - `ServidorConsole/ServidorConsole.dpr` (aplicação console)
  - `ServidorWinService/WinServiceLanchonete.dpr` (serviço Windows)
- **Padrões Principais**:
  - **Controllers**: Recebem requisições HTTP sob `/v1/...` (com rotas legadas sem `/v1` mantidas para compatibilidade em alguns controllers).
  - **Strategy (`iOperacoesStrategy` / `TOperacaoVenda`)**: Orquestra a criação atômica de uma venda e todo o seu desdobramento fiscal, de estoque e financeiro dentro de uma única transação (`TFDTransaction`).
  - **Services (`TProducaoService`, `TNFCeParserService`)**: Garantem DDL incremental em tempo de execução (`GarantirEstrutura`), calculam custos/baixas de insumos por ficha técnica e fazem parsing de NFC-e.

---

## 2. Esquema de Comanda por Mesas (Modelo Híbrido: Comandas e Fichas)

O controle de consumo no salão é implementado em `Shared/Controllers/Mesas.Controller.pas` e `Shared/Controllers/Comandas.Controller.pas`. Atualmente o sistema opera com **dois modelos coexistentes** para suportar tanto o controle tradicional por **Mesa/Comanda** quanto o controle por **Ficha (`PEDIDOS`)**:

### 2.1. Estados da Mesa (`MESAS.MES_ESTADO`)

| Estado | Significado | Regra de cálculo no `GET /v1/mesas` |
| :--- | :--- | :--- |
| **`'A'`** | Aberta / Livre | Quando não há pedidos/comandas ativos nem marcação `'E'`. |
| **`'O'`** | Ocupada | Quando `PEDIDOS` possui `PED_STATUS_FICHA = 'A'` ou `COMANDAS` possui `COM_DATA_FECHAMENTO IS NULL`. |
| **`'E'`** | Excluída — Conferir | Prioridade máxima no `CASE`: ocorre quando `MES_ESTADO = 'E'` ou quando existe ficha com `PED_STATUS_FICHA = 'E'`. |

> O total da mesa (`MES_VALOR`) exibido na listagem soma os itens ativos em `PED_EST` (de fichas abertas) com `COMANDAS.COM_VALOR` (de comandas abertas).

### 2.2. Fluxo A — Consumo por Ficha (`PEDIDOS` + `PED_EST` + `PE_ADICIONAIS`)

Acionado quando o payload (`TModelComanda`) informa **`Comanda > 0`** (número da ficha) no `POST /v1/comandas` ou `PUT /v1/comandas/:codigo`, ou quando já existe uma ficha aberta em `PEDIDOS` (`PED_STATUS_FICHA = 'A'`):

1. **Abertura / Localização da Ficha**:
   - Procura a última `PEDIDOS` aberta (`PED_STATUS_FICHA = 'A'`) por `PED_FICHA` (ou `PED_MESA`).
   - Se não existir, insere novo registro em `PEDIDOS` com `PED_STATUS_FICHA = 'A'`, `PED_ESTADO = 1`, `PED_CLI = 1`, `PED_CLI_NOME = 'CONSUMIDOR'`, `PED_TIPO = 'Confirmar'`.
2. **Inserção de Itens**:
   - Grava em `PED_EST` com `PE_ESTADO = 'A'`, `PE_MESA` e `PE_ID_AGRUPAMENTO` (usado para agrupar itens compostos, como sabores/partes de um mesmo item).
   - No `PUT /v1/comandas/:codigo`, os adicionais/complementos de cada item são gravados em `PE_ADICIONAIS`.
3. **Recálculo**:
   - Soma `PE_VALOR` dos itens com `COALESCE(PE_ESTADO, 'A') <> 'E'` e atualiza `PEDIDOS.PED_VALOR` e `PEDIDOS.PED_MESA`.
   - Atualiza `MESAS.MES_ESTADO = 'O'`.

### 2.3. Fluxo B — Consumo por Comanda Tradicional (`COMANDAS` + `COM_PRO` + `CP_ADICIONAIS` + `CP_OPCOES`)

Acionado quando `Comanda <= 0` no `POST /v1/comandas`, ou quando já existe registro aberto na tabela `COMANDAS` (`COM_DATA_FECHAMENTO IS NULL`) sem ficha vinculada:

1. **Abertura / Atualização**:
   - `POST /v1/comandas`: Cria registro em `COMANDAS` (`GEN_COM_CODIGO`), preenchendo `COM_DATA_ABERTURA` e `COM_HORA_ABERTURA`.
   - `PUT /v1/comandas/:codigo`: Localiza a `COMANDAS` aberta (`COM_DATA_FECHAMENTO IS NULL`) pela mesa ou número da comanda.
2. **Itens e Customizações**:
   - Itens gravados em `COM_PRO` (`GEN_CP_CODIGO`, `CP_ESTADO = 'A'`, `CP_ID_AGRUPAMENTO`).
   - Adicionais pagos gravados em `CP_ADICIONAIS` (`GEN_CP_ADICIONAIS`) apontando para `ADICIONAIS`.
   - Opções de níveis/sabores (ex.: borda, tamanho, sabores com seleção mínima/máxima) gravadas em `CP_OPCOES` (`GEN_CP_OPCOES`).
3. **Recálculo do Total (`COM_VALOR`)**:
   - `COM_VALOR = SUM(CP_VALOR) + SUM(ADI_VALOR * CA_QUANTIDADE) + SUM(CO_VALOR * CO_QUANTIDADE)` (considerando apenas `CP_ESTADO <> 'E'`).
   - Atualiza `MESAS.MES_ESTADO = 'O'`.

### 2.4. Listagem Unificada, Exclusão Lógica e Encerramento

- **Fichas da Mesa (`GET /v1/mesas/:codigo/fichas`)**: Executa `UNION ALL` entre `PEDIDOS` (`PED_STATUS_FICHA IN ('A', 'E')`) e `COMANDAS` abertas com `COM_COMANDA > 0` que não estejam em `PEDIDOS`.
- **Exclusão de Item (`DELETE /v1/comandas/:codigo/itens`)**:
  - Verifica se `:codigo` pertence a `PED_EST` (ficha) ou `COM_PRO` (comanda).
  - Não apaga fisicamente o item: marca `PE_ESTADO = 'E'` ou `CP_ESTADO = 'E'`.
  - Se houver `ID_AGRUPAMENTO`, marca `'E'` em **todos os itens com o mesmo ID de agrupamento**.
  - Exclui os complementos (`PE_ADICIONAIS` / `CP_ADICIONAIS`) e recalcula o total.
  - Se a quantidade de itens restantes (`QTD`) chegar a `0`:
    - **Ficha**: `PED_VALOR = 0`, `PED_STATUS_FICHA = 'E'` e `MESAS.MES_ESTADO = 'E'`.
    - **Comanda**: `COM_VALOR = 0`, `COM_DATA_FECHAMENTO = Date` e `MESAS.MES_ESTADO = 'E'`.
- **Encerramento (`PUT /v1/comandas/:codigo/encerrar`)**:
  - Altera `MESAS.MES_ESTADO = 'A'` (libera a mesa) e grava `COM_DATA_FECHAMENTO` e `COM_HORA_FECHAMENTO` na última `COMANDAS` aberta da mesa.
  - A conversão financeira da venda propriamente dita é enviada pelo cliente no endpoint `POST /v1/vendas`.

```mermaid
flowchart TD
    A["POST ou PUT /v1/comandas"] --> B{"Comanda > 0 ou Ficha aberta?"}
    B -- Sim --> C["PEDIDOS (PED_STATUS_FICHA = 'A')"]
    C --> D["PED_EST + PE_ADICIONAIS"]
    B -- Nao --> E["COMANDAS (COM_DATA_FECHAMENTO IS NULL)"]
    E --> F["COM_PRO + CP_ADICIONAIS + CP_OPCOES"]
    D --> G["Recalcula total e marca MESAS = 'O'"]
    F --> G
    G --> H{"DELETE item"}
    H -- Sobrou item --> G
    H -- Zerou itens --> I["Marca Ficha/Mesa = 'E' (Conferir Exclusao)"]
    G --> J["PUT /encerrar -> Libera Mesa ('A') + fecha COMANDAS"]
    J --> K["POST /v1/vendas -> Faturamento definitivo"]
```

---

## 3. Método de Faturamento e Vendas (`POST /v1/vendas`)

O fechamento financeiro e fiscal de uma venda (seja balcão, mesa/comanda ou entrega) é processado por `TVendasController.Post` (`Shared/Model/Vendas/UnitVendas.Controller.pas`) delegando ao Strategy `TOperacaoVenda` (`Shared/Model/Operacoes Strategy/Venda/UnitOperacao.Venda.pas`).

### 3.1. Controle de Concorrência e Transação

1. Entra em seção crítica global `TMonitor.Enter(VendaPostLock)`.
2. Garante a estrutura auxiliar de produção via `TProducaoService.GarantirEstrutura`.
3. Abre transação explícita `TFDTransaction` com parâmetros `write`, `read_committed`, `rec_version`, `nowait`.
4. Executa os **5 passos do Strategy** em sequência (em caso de erro, realiza `Rollback` completo):

```mermaid
sequenceDiagram
    participant C as Cliente PDV
    participant VC as TVendasController
    participant OV as TOperacaoVenda
    participant PS as TProducaoService
    participant DB as Firebird

    C->>VC: POST /v1/vendas (Vendas + Itens + PedFat + PFParcelas)
    VC->>OV: InsereOperacao()
    OV->>DB: INSERT VENDAS (VEN_FAT = GEN_FAT) + INSERT DAV
    VC->>OV: InsereItens()
    loop Para cada TVenEst
        OV->>DB: INSERT VE_ADICIONAIS e VE_OPCOES
        OV->>PS: BaixarInsumosECalcularCusto(PRODUTO/OPCAO/ADICIONAL)
        PS->>DB: Baixa MP em PRODUTOS + registra HIS_PRO (se tiver Ficha Tecnica)
        OV->>DB: INSERT VEN_EST + HIS_PRO + DAV_PRO (+ baixa PRODUTOS se sem ficha)
    end
    VC->>OV: InserePedFat()
    OV->>DB: INSERT PED_FAT
    VC->>OV: InserePFParcela()
    OV->>DB: INSERT PF_PARCELA (PP_ESTADO = 2)
    VC->>OV: InsereFaturamento()
    OV->>DB: INSERT FATURAMENTOS
    loop Para cada Parcela
        OV->>DB: SELECT TIPO_PGM + INSERT RECEBIMENTOS
        alt Condicao A Vista (TP = 0 ou TP_CONDICAO = 'V')
            OV->>DB: INSERT MOVIMENTACOES (Caixa 1.1) + UPDATE CAIXA.CAI_VALORD
            opt TP_CON > 0 (Conta vinculada)
                OV->>DB: UPDATE MOV_ESTADO = 'B' + Transf. Caixa(5.4) -> Conta(1.1)
            end
            OV->>DB: INSERT REC_PGM (baixa imediata)
        else Condicao A Prazo
            OV->>DB: INSERT REC_PGM zerado (titulo em aberto)
        end
    end
    VC->>DB: COMMIT
```

### 3.2. Detalhamento dos 5 Passos de `TOperacaoVenda`

1. **`InsereOperacao`**:
   - Incrementa `GEN_FAT` e define `VEN_CODIGO` (se `0`, usa `GeraCodigo('VENDAS', 'VEN_CODIGO')`).
   - Grava `VENDAS` com `VEN_DATAC = 01/01/1900` (sentinela de venda ativa/não cancelada), `VEN_DEVOLUCAO_P = 'N'`, `VEN_DAV = 2`.
   - Cria registro espelho em `DAV` (`GEN_DAV`, `DAV_ESTADO = 2`, `DAV_FUNCAO = 'ORCAMENTO'`, `DAV_FATURA = FPed_Fat.FAT`).

2. **`InsereItens`**:
   - Para cada item (`TVenEst`):
     - Gera `VE_CODIGO` (`GEN_VE`).
     - Grava os adicionais em `VE_ADICIONAIS` (`GEN_VE_ADICIONAIS`) e opções de níveis em `VE_OPCOES` (`GEN_VE_OPCOES`, atualizando `VO_OP`).
     - **Baixa por Ficha Técnica (`TProducaoService.BaixarInsumosECalcularCusto`)**:
       - Busca `FICHA_TECNICA` ativa (`FT_ATIVO = 'S'`) para `'ADICIONAL'`, `'OPCAO'` e `'PRODUTO'`.
       - Suporta sub-receitas recursivas até profundidade 8 (`Depth < 8`), convertendo unidades (`G <-> KG`, `MG <-> G`, `ML <-> L`), considerando rendimento efetivo (`FT_RENDIMENTO * (1 - FT_PERDA_PERC/100)`) e custos indiretos (`FT_CUSTO_INDIRETO`).
       - Quando há ficha técnica, baixa diretamente o estoque dos insumos em `PRODUTOS` (se `PRO_ESTOQUE` não contiver `'N'`) e grava histórico em `HIS_PRO` (`HP_ORIGEM = 'PROD - VD #' + CodVenda`, `HP_TIPO = 'S'`).
     - Se o produto **não** usou ficha técnica e `PRO_ESTOQUE` não contiver `'N'`, subtrai `VE_QUANTIDADE` de `PRODUTOS.PRO_QUANTIDADE`.
     - Recalcula `VE_VALOR` (se `0`, assume soma de complementos + opções), `VE_VALORC`, `VE_VALORCM` e `VE_LUCRO`.
     - Grava `VEN_EST`, registra saída principal em `HIS_PRO` (`HP_TIPO = 'S'`, `HP_TIPO2 = 1`) e grava espelho fiscal em `DAV_PRO` (`GEN_DP`).

3. **`InserePedFat`**:
   - Soma `Valorpg` de todas as parcelas e grava o cabeçalho de vínculo em `PED_FAT` (`GEN_PF`, `PF_COD_PED = VEN_CODIGO`, `PF_FAT = FAT`).

4. **`InserePFParcela`**:
   - Grava cada parcela em `PF_PARCELA` (`GEN_PFP`, `PP_ESTADO = 2`, `PP_DUPLICATA = FAT + '-' + Parcela + '/' + TotalParcelas`).

5. **`InsereFaturamento`**:
   - Grava `FATURAMENTOS` (`FAT_CODIGO = FPed_Fat.FAT`, `FAT_TIPO = 1`, `FAT_TIPOPGM = integer(TTipoFatura)`).
   - Para cada parcela, consulta `TIPO_PGM` (`PP_TP`):
     - Cria título em `RECEBIMENTOS` (`GEN_REC`): `REC_ESTADO = 3` (baixado/à vista) quando `TP = 0` ou `TP_CONDICAO = 'V'`; caso contrário `REC_ESTADO = 1` (em aberto/a prazo).
     - **Se à vista**:
       - Lança crédito no caixa (`MOV_CON = 0`, `MOV_PLANO = '1.1'`, `MOV_NOME = 'VENDA'`, `MOV_DESCRICAO = 'VD - ' + Cliente`) via `TMovimentacoes.Executar`, que atualiza `CAIXA.CAI_VALORD` atomicamente.
       - Se `TIPO_PGM.TP_CON > 0`: marca a movimentação anterior como `'B'` (`MOV_ESTADO`), lança débito de transferência do caixa (`MOV_TIPO = 5`, `MOV_PLANO = '5.4'`, também marcado `'B'`) e credita a conta destino (`MOV_CON = TP_CON`, `MOV_PLANO = '1.1'`).
       - Grava a baixa financeira em `REC_PGM` (`GEN_RR`).
     - **Se a prazo**:
       - Insere registro zerado em `REC_PGM` (`InsereRegistroPrazo`), mantendo o título em aberto em `RECEBIMENTOS` (consultado posteriormente em `GET /v1/clientes/:id/credito`).

---

## 4. Demais Fluxos Conectados ao PDV

- **Caixa e Fluxo de Caixa (`Shared/Controllers/FluxoCaixa.Controller.pas`)**:
  - `POST /v1/caixa/abrir`: Verifica se o último caixa do `CAI_PDV` possui `CAI_HORAF IS NULL` (se nulo, impede abertura duplicada). Caso fechado, cria novo `CAIXA` herdando `CAI_VALORD`, `CAI_VALORC`, `CAI_VALOR_CARTAO` anteriores.
  - `POST /v1/caixa/fechar`: Atualiza `CAI_DATAF`, `CAI_HORAF`, `CAI_FUN`, `CAI_BAL`.
  - `POST /v1/fluxo-caixa/lancamentos`: Registra `SUPRIMENTO` (crédito, `MOV_PLANO = '6.9'`) ou `SANGRIA` (débito, `MOV_PLANO = '7.9'`, validando se há saldo disponível em `MOVIMENTACOES`).
- **Despesas (`Shared/Model/Despesas/UnitDespesas.Controller.pas`)**:
  - `POST /v1/despesas`: Grava em cadeia `CUSTOS` (`GEN_CUST`) -> `FATURAMENTO2` (`GEN_FAT2`) -> `PAGAMENTOS` (`GEN_PAG`) -> `MOVIMENTACOES` (`GEN_MOV`, `MOV_PLANO = '2.2'`, débito no caixa/conta) -> `PAG_PGM` (`GEN_PP`). Se `Conta > 0`, faz transferência do caixa (`5.4`) e debita a conta destino (`2.2`).
- **Importação de NFC-e (`Shared/Controllers/NFCe.Controller.pas`)**:
  - `POST /v1/nfce/parse`: Extrai dados via URL/XML (`TNFCeParserService`), verifica duplicidade em `NFCE_IMPORTACOES` por chave de 44 dígitos, identifica fornecedor por CNPJ e sugere vínculos históricos salvos em `PROD_FORN_MAP` ou por EAN/GTIN.
  - `POST /v1/nfce/confirmar`: Em transação única, cria fornecedor se necessário, lança compra (`COMPRAS` + `COM_EST`) ou despesa (`CUSTOS`), atualiza custo médio e estoque em `PRODUTOS` + `HIS_PRO`, recalcula fichas técnicas em cascata (`TProducaoService.RecalcularEmCascata`), gera financeiro (`FATURAMENTO2`, `PAGAMENTOS`, `PAG_PGM`, `MOVIMENTACOES`), memoriza o mapeamento em `PROD_FORN_MAP` e registra a auditoria em `NFCE_IMPORTACOES` / `NFCE_IMPORTACAO_ITENS`.
- **Relatórios (`Shared/Controllers/Relatorios.Controller.pas`)**:
  - `GET /v1/relatorios/resumo`: Consolida `VENDAS`, `MOVIMENTACOES` (`MOV_CON = 0`) e top 5 produtos em `VEN_EST`.
  - `GET /v1/relatorios/vendas-analitico`: Cruza `VENDAS`, `VEN_EST`, `VE_ADICIONAIS`, `GRADES`, `TAMANHOS`, `PED_FAT`, `FATURAMENTOS`, `RECEBIMENTOS`, `FORMAS_PAGAMENTO` e `TIPO_PGM`, filtrando vendas ativas (`VEN_DATAC = '01/01/1900'`) e canceladas (`VEN_DATAC` no período).
- **Controle de Senhas (`Shared/Controllers/UnitControleSenhas.Controller.pas`)**:
  - Incrementa ou zera o generator `GEN_CONTROLE_SENHAS` para chamadas de painel/retirada.

---

## 5. Diagrama Entidade-Relacionamento (Visão Geral)

```mermaid
erDiagram
    MESAS ||--o{ COMANDAS : "COM_MESA"
    MESAS ||--o{ PEDIDOS : "PED_MESA"
    COMANDAS ||--o{ COM_PRO : "CP_COM"
    COM_PRO ||--o{ CP_ADICIONAIS : "CA_CP"
    COM_PRO ||--o{ CP_OPCOES : "CO_CP"
    PEDIDOS ||--o{ PED_EST : "PE_PED"
    PED_EST ||--o{ PE_ADICIONAIS : "PA_PE"

    PRODUTOS ||--o{ GRADES : "GRA_PRO"
    TAMANHOS ||--o{ GRADES : "GRA_TAM"
    PRODUTOS ||--o{ NIVEIS : "NI_PRO"
    NIVEIS ||--o{ OPCOES : "OP_NI"
    GRUPO_1 ||--o{ GRUPOS : "GRU_G1"
    GRUPOS ||--o{ PRODUTOS : "PRO_GRU"
    GRUPO_1 ||--o{ ADICIONAIS : "ADI_G1"

    FICHA_TECNICA ||--o{ FICHA_TECNICA_ITENS : "FTI_FT"
    PRODUTOS ||--o{ FICHA_TECNICA_ITENS : "FTI_PRO_INSUMO"

    VENDAS ||--o{ VEN_EST : "VE_VEN"
    VEN_EST ||--o{ VE_ADICIONAIS : "VA_VE"
    VEN_EST ||--o{ VE_OPCOES : "VO_VE"
    VENDAS ||--|| DAV : "DAV_VENDA"
    DAV ||--o{ DAV_PRO : "DP_DAV"

    VENDAS ||--o{ PED_FAT : "PF_COD_PED"
    PED_FAT ||--o{ PF_PARCELA : "PP_PF"
    TIPO_PGM ||--o{ PF_PARCELA : "PP_TP"
    FATURAMENTOS ||--o{ RECEBIMENTOS : "REC_FAT"
    RECEBIMENTOS ||--o{ REC_PGM : "RP_REC"
    CAIXA ||--o{ MOVIMENTACOES : "MOV_CAI"
    MOVIMENTACOES ||--o{ REC_PGM : "RP_MOV"
```

---

## 6. Schema Completo das Tabelas e Campos

### 6.1. Mesas, Comandas e Fichas

#### `MESAS` *(SQL direto — `Mesas.Controller.pas`, `Comandas.Controller.pas`)*
- `MES_CODIGO` (PK)
- `MES_NOME`
- `MES_ESTADO` (`'A'` = Aberta/Livre, `'O'` = Ocupada, `'E'` = Excluída/Conferir)

#### `COMANDAS` *(SQL direto — `GEN_COM_CODIGO`)*
- `COM_CODIGO` (PK)
- `COM_MESA`
- `COM_COMANDA`
- `COM_DATA_ABERTURA`
- `COM_HORA_ABERTURA`
- `COM_DATA_FECHAMENTO`
- `COM_HORA_FECHAMENTO`
- `COM_DATAC`
- `COM_VALOR`

#### `COM_PRO` *(SQL direto — `GEN_CP_CODIGO`)*
- `CP_CODIGO` (PK)
- `CP_COM` (FK -> `COMANDAS.COM_CODIGO`)
- `CP_PRO` (FK -> `PRODUTOS.PRO_CODIGO`)
- `CP_QUANTIDADE`
- `CP_VALOR`
- `CP_GRA` (FK -> `GRADES.GRA_CODIGO`)
- `CP_OBS`
- `CP_ESTADO` (`'A'` / `'E'`)
- `CP_USU`
- `CP_HORA`
- `CP_ID_AGRUPAMENTO`

#### `CP_ADICIONAIS` ([UnitCpAdicionais.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/CpAdicionais/UnitCpAdicionais.Model.pas) — `GEN_CP_ADICIONAIS`)
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `CA_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` | PK |
| `CA_CP` | `INTEGER` | FK -> `COM_PRO.CP_CODIGO` |
| `CA_ADI` | `INTEGER` | FK -> `ADICIONAIS.ADI_CODIGO` |
| `CA_QUANTIDADE` | `NUMERIC(9,2)` | Quantidade do adicional |

#### `CP_OPCOES` ([UnitCpOpcoes.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/CpOpcoes/UnitCpOpcoes.Model.pas) — `GEN_CP_OPCOES`)
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `CO_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` | PK |
| `CO_NOME` | `VARCHAR(100)` | Nome da opção selecionada |
| `CO_CP` | `INTEGER` | FK -> `COM_PRO.CP_CODIGO` |
| `CO_NI` | `INTEGER` | FK -> `NIVEIS.NI_CODIGO` |
| `CO_QUANTIDADE` | `NUMERIC(9,2)` | Quantidade da opção |
| `CO_VALOR` | `NUMERIC(9,2)` | Valor adicional |
| `CO_ATIVO` | `CHAR(1)` | `'S'` / `'N'` |
| `CO_SELECIONADO` | `CHAR(1)` | `'S'` / `'N'` |
| `CO_OP` | `INTEGER` | FK -> `OPCOES.OP_CODIGO` |

#### `PEDIDOS` *(SQL direto — `GEN_PED`)*
- `PED_CODIGO` (PK), `PED_FICHA`, `PED_MESA`, `PED_STATUS_FICHA` (`'A'`/`'E'`), `PED_DATA`, `PED_HORA`, `PED_VALOR`, `PED_ESTADO`, `PED_CLI`, `PED_CLI_NOME`, `PED_FUN`, `PED_TIPO`, `PED_OBS`, `PED_ENTREGA_VIAGEM`, `PED_TAXA_ENTREGA`, `PED_TROCO`, `PED_TIPO_PGM`, `PED_VLR_PAGO`

#### `PED_EST` *(SQL direto — `GEN_VE`)*
- `PE_CODIGO` (PK), `PE_PED` (FK -> `PEDIDOS.PED_CODIGO`), `PE_PRO` (FK -> `PRODUTOS.PRO_CODIGO`), `PE_NOME`, `PE_QUANTIDADE`, `PE_VALOR`, `PE_GRA`, `PE_OBS`, `PE_ESTADO` (`'A'`/`'E'`), `PE_USU`, `PE_HORA`, `PE_ID_AGRUPAMENTO`, `PE_MESA`

#### `PE_ADICIONAIS` *(SQL direto — `GEN_PE_ADICIONAIS`)*
- `PA_CODIGO` (PK), `PA_PE` (FK -> `PED_EST.PE_CODIGO`), `PA_ADI` (FK -> `ADICIONAIS.ADI_CODIGO`), `PA_QUANTIDADE`

---

### 6.2. Vendas, Itens Vendidos e DAV

#### `VENDAS` ([UnitVendas.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Vendas/UnitVendas.Model.pas))
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `VEN_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` | PK |
| `VEN_DATA` | `DATE` | Data da venda |
| `VEN_VALOR` | `NUMERIC(9,2)` | Valor total |
| `VEN_HORA` | `TIME` | Hora da venda |
| `VEN_FUN` | `SMALLINT` | FK -> `FUNCIONARIOS.FUN_CODIGO` |
| `VEN_NF` | `INTEGER` | Número/código NF |
| `VEN_DIFERENCA` | `NUMERIC(9,2)` | Desconto/acréscimo/diferença |
| `VEN_DATAC` | `DATE` | Data cancelamento (`01/01/1900` = ativa) |
| `VEN_FAT` | `INTEGER` | FK -> `FATURAMENTOS.FAT_CODIGO` |
| `VEN_DAV` | `SMALLINT` | Status DAV |
| `VEN_CLI` | `INTEGER` | FK -> `CLIENTES.CLI_CODIGO` |
| `VEN_DEVOLUCAO_P` | `VARCHAR(1)` | `'S'` / `'N'` |
| `VEN_TIPO_PEDIDO` | `VARCHAR(10)` | Tipo de pedido (ex.: balcão/mesa/entrega) |
| `VEN_TAXA_ENTREGA` | `NUMERIC(9,2)` | Taxa de entrega |
| `VEN_FORMA_PGTO` | `INTEGER` | FK -> `FORMAS_PAGAMENTO.FP_CODIGO` |
| `VEN_NOME_CLIENTE` | `VARCHAR(100)` | Nome do cliente (consumidor avulso) |
| `VEN_ID_PEDIDO` | `VARCHAR(500)` | Identificador externo/origem do pedido |

#### `VEN_EST` ([UnitVenEst.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/VenEst/UnitVenEst.Model.pas) — `GEN_VE`)
| Campo | Tipo |
| :--- | :--- |
| `VE_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `VE_VALOR` | `NUMERIC(9,4)` |
| `VE_QUANTIDADE` | `NUMERIC(9,4)` |
| `VE_VEN` | `INTEGER` (FK -> `VENDAS.VEN_CODIGO`) |
| `VE_PRO` | `INTEGER` (FK -> `PRODUTOS.PRO_CODIGO`) |
| `VE_LUCRO` | `NUMERIC(9,4)` |
| `VE_VALORR` | `NUMERIC(9,4)` |
| `VE_VALORL` | `NUMERIC(9,4)` |
| `VE_VALORF` | `NUMERIC(9,4)` |
| `VE_DIFERENCA` | `NUMERIC(9,4)` |
| `VE_LIQUIDO` | `SMALLINT` |
| `VE_VALOR2` | `NUMERIC(9,4)` |
| `VE_VALORCM` | `NUMERIC(9,4)` |
| `VE_ALIQUOTA` | `NUMERIC(5,2)` |
| `VE_GTIN` | `VARCHAR(14)` |
| `VE_EMBALAGEM` | `VARCHAR(10)` |
| `VE_VALORB` | `NUMERIC(9,4)` |
| `VE_DESCONTO` | `FLOAT` |
| `VE_VALORC` | `NUMERIC(9,4)` |
| `VE_OBS` | `VARCHAR(100)` |
| `VE_GRA` | `INTEGER` (FK -> `GRADES.GRA_CODIGO`) |
| `VE_SEMENTE_TRATADA` | `CHAR(1)` |
| `VE_VALOR_PARTIDA` | `NUMERIC(12,4)` |
| `VE_VARIACAO` | `NUMERIC(12,4)` |
| `VE_USU` | `INTEGER` |

#### `VE_ADICIONAIS` ([UnitVeAdicionais.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/VeAdicionais/UnitVeAdicionais.Model.pas) — `GEN_VE_ADICIONAIS`)
| Campo | Tipo |
| :--- | :--- |
| `VA_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `VA_VE` | `INTEGER` (FK -> `VEN_EST.VE_CODIGO`) |
| `VA_ADI` | `INTEGER` (FK -> `ADICIONAIS.ADI_CODIGO`) |
| `VA_QUANTIDADE` | `NUMERIC(9,2)` |
| `VA_VALOR` | `NUMERIC(9,2)` |

#### `VE_OPCOES` ([UnitVeOpcoes.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/VeOpcoes/UnitVeOpcoes.Model.pas) + [UnitProducao.Service.pas](file:///F:/Projetos/servidorPDV/Shared/Services/UnitProducao.Service.pas#L178-L184) — `GEN_VE_OPCOES`)
| Campo | Tipo |
| :--- | :--- |
| `VO_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `VO_VE` | `INTEGER` (FK -> `VEN_EST.VE_CODIGO`) |
| `VO_NIVEL` | `INTEGER` (FK -> `NIVEIS.NI_CODIGO`) |
| `VO_QUANTIDADE` | `NUMERIC(9,2)` |
| `VO_VALOR` | `NUMERIC(9,2)` |
| `VO_OP` | `INTEGER` (FK -> `OPCOES.OP_CODIGO`, criado via `ALTER TABLE`) |

#### `DAV` ([UnitDAV.Model.pas](file:///F:/Projetos/FormsComuns/Classes/DAV/UnitDAV.Model.pas#L137-L208) — `GEN_DAV`)
| Campo | Tipo |
| :--- | :--- |
| `DAV_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `DAV_DATA` | `DATE` |
| `DAV_HORA` | `TIME` |
| `DAV_FUN` | `INTEGER` |
| `DAV_VALOR` | `NUMERIC(12,4)` |
| `DAV_CLI` | `INTEGER` |
| `DAV_FORMAS_PGM` | `VARCHAR(100)` |
| `DAV_VALIDADE` | `VARCHAR(30)` |
| `DAV_ESTADO` | `SMALLINT` |
| `DAV_NOVO` | `INTEGER` |
| `DAV_FUNCAO` | `VARCHAR(20)` |
| `DAV_VENDA` | `INTEGER` (FK -> `VENDAS.VEN_CODIGO`) |
| `DAV_CLIENTE` | `VARCHAR(50)` |
| `DAV_CPF_CNPJ` | `VARCHAR(18)` |
| `DAV_NF` | `INTEGER` |
| `DAV_VALOR_FISCAL` | `NUMERIC(12,4)` |
| `DAV_FATURA` | `INTEGER` |
| `DAV_TIPO_VALOR_VENDA` | `VARCHAR(10)` |
| `DAV_VALOR_VENDA` | `NUMERIC(12,4)` |
| `DAV_TIPO_NF` | `VARCHAR(5)` |
| `DAV_TIPO_EMISSAO` | `VARCHAR(30)` |

#### `DAV_PRO` ([UnitDAV.Model.pas](file:///F:/Projetos/FormsComuns/Classes/DAV/UnitDAV.Model.pas#L28-L133) — `GEN_DP`)
| Campo | Tipo |
| :--- | :--- |
| `DP_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `DP_DAV` | `INTEGER` (FK -> `DAV.DAV_CODIGO`) |
| `DP_PRO` | `INTEGER` |
| `DP_QUANTIDADE` | `NUMERIC(18,6)` |
| `DP_VALOR` | `NUMERIC(12,4)` |
| `DP_VALORR` | `NUMERIC(12,4)` |
| `DP_VALORL` | `NUMERIC(12,4)` |
| `DP_VALORF` | `NUMERIC(12,4)` |
| `DP_LUCRO` | `NUMERIC(12,4)` |
| `DP_ALIQICMS` | `VARCHAR(5)` |
| `DP_NOME` | `VARCHAR(100)` |
| `DP_GTIN` | `VARCHAR(14)` |
| `DP_EMBALAGEM` | `VARCHAR(10)` |
| `DP_CANCELADO` | `CHAR(1)` |
| `DP_DATA` | `DATE` |
| `DP_NITEM` | `SMALLINT` |
| `DP_ACRESCIMO` | `NUMERIC(12,2)` |
| `DP_DESCONTO` | `NUMERIC(12,2)` |
| `DP_SIT_TRIB` | `CHAR(1)` |
| `DP_BAIXADO` | `CHAR(1)` |
| `DP_DERIVADO` | `INTEGER` |
| `DP_COMPRIMENTO` | `NUMERIC(9,2)` |
| `DP_VALOR_FISCAL` | `NUMERIC(12,4)` |
| `DP_NI` | `INTEGER` |
| `DP_QUANTIDADE_PAUTA` | `NUMERIC(18,6)` |
| `DP_ACAO` | `VARCHAR(20)` |
| `DP_VALOR_VENDA` | `NUMERIC(12,4)` |
| `DP_VE` | `INTEGER` |
| `DP_ALERTAS` | `VARCHAR(30)` |

---

### 6.3. Faturamento, Contas a Receber, Caixa e Movimentações

#### `PED_FAT` ([UnitPedFat.Model.pas](file:///F:/Projetos/FormsComuns/Classes/PedFat/UnitPedFat.Model.pas#L19-L90) — `GEN_PF`)
| Campo | Tipo |
| :--- | :--- |
| `PF_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `PF_DATA` | `DATE` |
| `PF_TABELA` | `VARCHAR(20)` (ex.: `'VENDAS'`) |
| `PF_COD_PED` | `INTEGER` (FK -> `VENDAS.VEN_CODIGO`) |
| `PF_CAMPO_FAT` | `VARCHAR(15)` |
| `PF_CAMPO_PED` | `VARCHAR(15)` |
| `PF_CLIENTE` | `VARCHAR(50)` |
| `PF_VALOR` | `NUMERIC(12,4)` |
| `PF_VALORPG` | `NUMERIC(12,4)` |
| `PF_COD_CLI` | `INTEGER` |
| `PF_FUN` | `SMALLINT` |
| `PF_PARCELAS` | `SMALLINT` |
| `PF_FAT` | `INTEGER` |
| `PF_VALORB` | `NUMERIC(12,4)` |
| `PF_DESCONTO` | `NUMERIC(12,4)` |
| `PF_DATAC` | `DATE` |
| `PF_CAMPO_DATAC` | `VARCHAR(15)` |
| `PF_TIPO` | `SMALLINT` |
| `PF_FICHA` | `SMALLINT` |

#### `PF_PARCELA` ([UnitPF_Parcela.Model.pas](file:///F:/Projetos/FormsComuns/Classes/PF_Parcela/UnitPF_Parcela.Model.pas#L14-L56) — `GEN_PFP`)
| Campo | Tipo |
| :--- | :--- |
| `PP_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `PP_PF` | `INTEGER` (FK -> `PED_FAT.PF_CODIGO`) |
| `PP_TP` | `INTEGER` (FK -> `TIPO_PGM.TP_CODIGO`) |
| `PP_VALOR` | `NUMERIC(12,4)` |
| `PP_VENCIMENTO` | `DATE` |
| `PP_JUROS` | `NUMERIC(9,4)` |
| `PP_DESCONTOS` | `NUMERIC(9,4)` |
| `PP_DUPLICATA` | `VARCHAR(30)` |
| `PP_VALORPG` | `NUMERIC(12,4)` |
| `PP_ESTADO` | `SMALLINT` (`2` = Faturado) |

#### `TIPO_PGM` ([UnitTipoPgm.Model.pas](file:///F:/Projetos/FormsComuns/Classes/TipoPgm/UnitTipoPgm.Model.pas#L14-L59))
| Campo | Tipo |
| :--- | :--- |
| `TP_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `TP_DESCRICAO` | `VARCHAR(20)` |
| `TP_CON` | `SMALLINT` (Conta destino de transferência automática) |
| `TP_TIPO` | `VARCHAR(2)` |
| `TP_NOME` | `VARCHAR(2)` |
| `TP_TITULO` | `VARCHAR(1)` (`'N'` / `'S'`) |
| `TP_CONDICAO` | `VARCHAR(10)` (`'V'` = À vista, `'P'` = A prazo) |
| `TP_ANALISAR` | `CHAR(1)` |
| `TP_DIAS_PRAZO_REC` | `SMALLINT` |
| `TP_TX_OPERACAO` | `NUMERIC(3,2)` |
| `TP_TX_ANTECIPACAO` | `NUMERIC(3,2)` |
| `TP_SUB_DES` | `INTEGER` |
| `TP_ORDENACAO` | `INTEGER` |

#### `FORMAS_PAGAMENTO` ([UnitFormasPagamento.Model.pas](file:///F:/Projetos/FormsComuns/Classes/FormaPagamento/Models/UnitFormasPagamento.Model.pas#L15-L68))
| Campo | Tipo |
| :--- | :--- |
| `FP_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `FP_DESCRICAO` | `VARCHAR(50)` |
| `FP_TIPO_PGM` | `SMALLINT` (FK -> `TIPO_PGM.TP_CODIGO`) |
| `FP_NPARCELAS` | `SMALLINT` |
| `FP_INTERVALO` | `SMALLINT` |
| `FP_TX_OPERACAO` | `NUMERIC(3,2)` |
| `FP_TX_ANTECIPACAO` | `NUMERIC(3,2)` |
| `FP_INICIO_INTERVALO` | `SMALLINT` |
| `FP_TOTAL_JUROS` | `NUMERIC(12,4)` |
| `FP_DEFALT` | `CHAR(1)` |
| `FP_APLICAVEL` | `CHAR(1)` |
| `FP_DATA_VENCIMENTO` | `DATE` |
| `FP_DIAS_CARENCIA` | `SMALLINT` |
| `FP_TIPO` | `VARCHAR(10)` |

#### `FATURAMENTOS` ([UnitFaturamento.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Faturamentos/UnitFaturamento.Model.pas#L14-L48) — `GEN_FAT`)
| Campo | Tipo |
| :--- | :--- |
| `FAT_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `FAT_CLI` | `INTEGER` |
| `FAT_VALOR` | `NUMERIC(9,2)` |
| `FAT_PARCELAS` | `SMALLINT` |
| `FAT_JUROS` | `NUMERIC(9,2)` |
| `FAT_TIPOPGM` | `SMALLINT` |
| `FAT_TIPO` | `SMALLINT` |
| `FAT_DESCRICAO` | `INTEGER` (Código da venda) |
| `FAT_DATA` | `DATE` |

#### `RECEBIMENTOS` ([UnitRecebimentos.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Recebimentos/UnitRecebimentos.Model.pas#L14-L72) — `GEN_REC`)
| Campo | Tipo |
| :--- | :--- |
| `REC_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `REC_VALOR` | `NUMERIC(9,2)` |
| `REC_VENCIMENTO` | `DATE` |
| `REC_ESTADO` | `SMALLINT` (`1` = Aberto, `3` = Baixado) |
| `REC_DUPLICATA` | `VARCHAR(30)` |
| `REC_FPG` | `SMALLINT` |
| `REC_FAT` | `INTEGER` (FK -> `FATURAMENTOS.FAT_CODIGO`) |
| `REC_JUROS` | `NUMERIC(9,2)` |
| `REC_DESCONTOS` | `NUMERIC(9,2)` |
| `REC_CAI` | `INTEGER` (FK -> `CAIXA.CAI_CODIGO`) |
| `REC_TIPO` | `VARCHAR(20)` |
| `REC_CON` | `SMALLINT` (FK -> `TIPO_PGM.TP_CODIGO`) |
| `REC_DATAR` | `DATE` |
| `REC_SITUACAO` | `SMALLINT` |
| `REC_DESCONTADO` | `VARCHAR(2)` |
| `REC_OBS` | `VARCHAR(100)` |

#### `REC_PGM` ([UnitRecPgm.Model.pas](file:///F:/Projetos/FormsComuns/Classes/RecPgm/UnitRecPgm.Model.pas#L14-L62) — `GEN_RR`)
| Campo | Tipo |
| :--- | :--- |
| `RP_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `RP_DATAPGM` | `DATE` |
| `RP_DINHEIRO` | `NUMERIC(9,2)` |
| `RP_CHEQUE` | `NUMERIC(9,2)` |
| `RP_REC` | `INTEGER` (FK -> `RECEBIMENTOS.REC_CODIGO`) |
| `RP_HORA` | `TIME` |
| `RP_FUN` | `SMALLINT` |
| `RP_CAI` | `INTEGER` |
| `RP_MOV` | `INTEGER` (FK -> `MOVIMENTACOES.MOV_CODIGO`) |
| `RP_JUROS` | `NUMERIC(9,2)` |
| `RP_DESCONTOS` | `NUMERIC(9,2)` |
| `RP_SINCRONIZADO` | `CHAR(1)` |

#### `CAIXA` ([UnitCaixa.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Caixa/UnitCaixa.Model.pas#L13-L66) — `GEN_CAI`)
| Campo | Tipo |
| :--- | :--- |
| `CAI_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `CAI_HORAI` | `TIME` |
| `CAI_HORAF` | `TIME` (`NULL` = Caixa aberto) |
| `CAI_DATAI` | `DATE` |
| `CAI_DATAF` | `DATE` |
| `CAI_VALORI` | `NUMERIC(9,2)` |
| `CAI_FUN` | `SMALLINT` |
| `CAI_VALORD` | `NUMERIC(9,2)` |
| `CAI_VALORC` | `NUMERIC(9,2)` |
| `CAI_SOBRA` | `NUMERIC(9,2)` |
| `CAI_FALTA` | `NUMERIC(9,2)` |
| `CAI_BAL` | `INTEGER` (FK -> `BALANCO.BAL_CODIGO`) |
| `CAI_LUCRO` | `NUMERIC(9,2)` |
| `CAI_PDV` | `SMALLINT` |
| `CAI_VALOR_CARTAO` | `NUMERIC(9,2)` |

#### `MOVIMENTACOES` ([UnitMovimentacoes.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Movimentacoes/UnitMovimentacoes.Model.pas#L76-L135) — `GEN_MOV`)
| Campo | Tipo |
| :--- | :--- |
| `MOV_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `MOV_CREDITO` | `NUMERIC(9,2)` |
| `MOV_DEBITO` | `NUMERIC(9,2)` |
| `MOV_DESCRICAO` | `VARCHAR(30)` |
| `MOV_TIPO` | `SMALLINT` (`1` = Entrada/Venda/Suprimento/Sangria, `2` = Despesa/Compra, `5` = Transferência) |
| `MOV_DATA` | `DATE` |
| `MOV_SALDOANT` | `NUMERIC(9,2)` |
| `MOV_CON` | `SMALLINT` (`0` = Caixa físico, `> 0` = Conta bancária/cartão) |
| `MOV_DATAHORA` | `TIMESTAMP` |
| `MOV_ORDENA` | `INTEGER` |
| `MOV_PLANO` | `VARCHAR(15)` (`'1.1'` Venda, `'2.1'` Compra, `'2.2'` Despesa, `'5.4'` Transferência, `'6.9'` Suprimento, `'7.9'` Sangria) |
| `MOV_NOME` | `VARCHAR(30)` |
| `MOV_CAI` | `INTEGER` (FK -> `CAIXA.CAI_CODIGO`) |
| `MOV_ESTADO` | `VARCHAR(1)` (`'A'` = Ativa, `'B'` = Baixada/Transferida) |
| `MOV_TROCO` | `NUMERIC(9,2)` |
| `MOV_SINCRONIZADA` | `CHAR(1)` |

#### `CONTAS` *(SQL direto)*
- `CON_CODIGO` (PK), `CON_DESCRICAO`, `CON_SALDO`, `CON_TIPO`

#### `BALANCO` *(SQL direto)*
- `BAL_CODIGO` (PK)

---

### 6.4. Despesas e Contas a Pagar

#### `SUB_DES` ([UnitSubDes.Model.pas](file:///F:/Projetos/FormsComuns/Classes/SubDes/UnitSubDes.Model.pas#L13-L44))
| Campo | Tipo |
| :--- | :--- |
| `SUD_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `SUD_NOME` | `VARCHAR(20)` |
| `SUD_DES` | `SMALLINT` |
| `SUD_VALORM` | `NUMERIC(9,2)` |
| `SUD_TIPO` | `VARCHAR(2)` |
| `SUD_DIA_MES` | `VARCHAR(5)` |
| `SUD_ESTADO` | `VARCHAR(10)` |
| `SUD_PLANO` | `VARCHAR(1)` |

#### `CUSTOS` ([UnitCustos.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Custos/UnitCustos.Model.pas#L13-L56) — `GEN_CUST`)
| Campo | Tipo |
| :--- | :--- |
| `CUST_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `CUST_DATA` | `DATE` |
| `CUST_NDOC` | `VARCHAR(50)` |
| `CUST_HISTORICO` | `VARCHAR(50)` |
| `CUST_SUD` | `SMALLINT` (FK -> `SUB_DES.SUD_CODIGO`) |
| `CUST_VALOR` | `NUMERIC(9,2)` |
| `CUST_FUN` | `SMALLINT` |
| `CUST_DATAC` | `DATE` |
| `CUST_FAT2` | `INTEGER` (FK -> `FATURAMENTO2.FAT2_CODIGO`) |
| `CUST_TIPO` | `VARCHAR(1)` (`'D'`) |
| `CUST_COD_FUN` | `SMALLINT` |
| `CUST_COD_FOR` | `SMALLINT` |

#### `FATURAMENTO2` ([UnitFaturamento2.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Faturamento2/UnitFaturamento2.Model.pas#L13-L47) — `GEN_FAT2`)
| Campo | Tipo |
| :--- | :--- |
| `FAT2_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `FAT2_TIPO` | `SMALLINT` (`1` = Compra, `2` = Despesa) |
| `FAT2_VALOR` | `NUMERIC(9,2)` |
| `FAT2_DESCRICAO` | `INTEGER` (Código `COMPRAS` ou `CUSTOS`) |
| `FAT2_TIPOPGM` | `SMALLINT` |
| `FAT2_PARCELAS` | `SMALLINT` |
| `FAT2_JUROS` | `NUMERIC(9,2)` |
| `FAT2_DATA` | `DATE` |
| `FAT2_COD_FDTF` | `INTEGER` |

#### `PAGAMENTOS` ([UnitPagamentos.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Pagamentos/UnitPagamentos.Model.pas#L13-L65) — `GEN_PAG`)
| Campo | Tipo |
| :--- | :--- |
| `PAG_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `PAG_VALOR` | `NUMERIC(9,2)` |
| `PAG_VENCIMENTO` | `DATE` |
| `PAG_JUROS` | `NUMERIC(9,2)` |
| `PAG_ESTADO` | `SMALLINT` (`1` = Aberto, `3` = Baixado) |
| `PAG_DUPLICATA` | `VARCHAR(30)` |
| `PAG_FPG` | `SMALLINT` |
| `PAG_FAT2` | `INTEGER` (FK -> `FATURAMENTO2.FAT2_CODIGO`) |
| `PAG_DESCONTOS` | `NUMERIC(9,2)` |
| `PAG_CAI` | `INTEGER` |
| `PAG_TIPO` | `VARCHAR(20)` |
| `PAG_SITUACAO` | `SMALLINT` |
| `PAG_OBS` | `VARCHAR(100)` |
| `PAG_CON` | `SMALLINT` |
| `PAG_DATAC` | `DATE` |

#### `PAG_PGM` ([UnitPagPgm.Model.pas](file:///F:/Projetos/FormsComuns/Classes/PagPgm/UnitPagPgm.Model.pas#L13-L55) — `GEN_PP`)
| Campo | Tipo |
| :--- | :--- |
| `PP_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `PP_DATAPGM` | `DATE` |
| `PP_DINHEIRO` | `NUMERIC(9,2)` |
| `PP_CHEQUE` | `NUMERIC(9,2)` |
| `PP_MOV` | `INTEGER` (FK -> `MOVIMENTACOES.MOV_CODIGO`) |
| `PP_PAG` | `INTEGER` (FK -> `PAGAMENTOS.PAG_CODIGO`) |
| `PP_HORA` | `TIME` |
| `PP_FUN` | `SMALLINT` |
| `PP_CAI` | `INTEGER` |
| `PP_JUROS` | `NUMERIC(9,2)` |
| `PP_DESCONTOS` | `NUMERIC(9,2)` |

---

### 6.5. Produtos, Cardápio, Estoque e Produção

#### `PRODUTOS` ([UnitProdutos.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Produtos/UnitProdutos.Model.pas#L13-L173))
| Campo | Tipo | Observação |
| :--- | :--- | :--- |
| `PRO_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` | PK |
| `PRO_EST` | `INTEGER` | - |
| `PRO_FOR` | `SMALLINT` | Fornecedor padrão |
| `PRO_FABRICANTE` | `VARCHAR(20)` | - |
| `PRO_QUANTIDADEM` | `SMALLINT` | Estoque mínimo |
| `PRO_QUANTIDADE` | `NUMERIC(9,2)` | Saldo atual em estoque |
| `PRO_VALORV` | `NUMERIC(9,4)` | Preço de venda |
| `PRO_VALORCM` | `NUMERIC(9,4)` | Custo médio |
| `PRO_VALORC` | `NUMERIC(9,4)` | Último custo |
| `PRO_VALORL` | `NUMERIC(9,4)` | Valor L / Operacional |
| `PRO_VALORF` | `NUMERIC(9,4)` | Valor F |
| `PRO_QUANTIDADEF` | `NUMERIC(9,2)` | - |
| `PRO_LOCAL` | `VARCHAR(20)` | - |
| `PRO_EMBALAGEM` | `VARCHAR(10)` | Unidade (`UN`, `KG`, `G`, `L`, `ML`, `PCT`) |
| `PRO_DATAUC` | `DATE` | Data última compra |
| `PRO_GRU` | `SMALLINT` | FK -> `GRUPOS.GRU_CODIGO` |
| `PRO_DESCRICAO` | `VARCHAR(30)` | - |
| `PRO_DATAUA` | `DATE` | Data última alteração |
| `PRO_ABC` | `VARCHAR(2)` | Curva ABC |
| `PRO_CODBARRA` | `VARCHAR(30)` | Código de barras |
| `PRO_VALORS` | `NUMERIC(9,2)` | - |
| `PRO_TOTALIZADOR` | `SMALLINT` | FK -> `TOTALIZADORES.TOT_CODIGO` |
| `PRO_NOME` | `VARCHAR(50)` | Nome do produto |
| `PRO_ESTADO` | `VARCHAR(8)` | `'ATIVO'` / `'INATIVO'` |
| `PRO_GTIN` | `VARCHAR(14)` | GTIN/EAN |
| `PRO_IAT` | `VARCHAR(1)` | `'A'` / `'T'` |
| `PRO_IPPT` | `VARCHAR(1)` | `'P'` / `'T'` |
| `PRO_SIT_TRIB` | `VARCHAR(20)` | Situação tributária |
| `PRO_ALIQICMS_OPINT` | `SMALLINT` | - |
| `PRO_PERC_RED_OPINT` | `NUMERIC(9,4)` | - |
| `PRO_UM` | `SMALLINT` | FK -> `UNIDADE_MED.UM_CODIGO` |
| `PRO_CST` | `VARCHAR(3)` | - |
| `PRO_GENERO` | `INTEGER` | - |
| `PRO_TT` | `INTEGER` | - |
| `PRO_NCM` | `VARCHAR(10)` | - |
| `PRO_CFOP` | `VARCHAR(5)` | - |
| `PRO_ESTOQUE` | `VARCHAR(5)` | Contendo `'N'` não baixa estoque |
| `PRO_CAMINHO` | `VARCHAR(10)` | - |
| `PRO_TIPO` | `VARCHAR(10)` | `'REVENDA'`, `'PRODUCAO'`, `'MP'` |
| `PRO_CEST` | `VARCHAR(10)` | - |
| `PRO_FCP` | `CHAR(1)` | - |
| `PRO_EXCECAO_NCM` | `SMALLINT` | - |
| `PRO_TIPO_ITEM` | `VARCHAR(2)` | - |
| `PRO_BALANCA` | `CHAR(1)` | - |
| `PRO_DIAS_VALIDADE` | `SMALLINT` | - |
| `PRO_VALORV_PRAZO` | `NUMERIC(12,4)` | - |
| `PRO_VALIDADE` | `CHAR(1)` | - |
| `PRO_TEXTO_SEMENTE_TRATADA` | `VARCHAR(200)` | - |
| `PRO_CAMINHO_IMAGEM` | `VARCHAR(1000)` | Caminho da imagem |
| `PRO_COMO_EH_VENDIDO` | `VARCHAR(10)` | - |

#### `GRUPO_1` ([UnitGrupos.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Grupos/UnitGrupos.Model.pas#L12-L24))
- `G1_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `G1_NOME` (`VARCHAR(50)`)

#### `GRUPOS` ([UnitSubGrupos.Model.pas](file:///F:/Projetos/FormsComuns/Classes/SubGrupos/UnitSubGrupos.Model.pas#L10-L28) + `Produtos.Controller.pas`)
- `GRU_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `GRU_NOME` (`VARCHAR(50)`), `GRU_G1` (`INTEGER` -> `GRUPO_1.G1_CODIGO`), `GRU_CAMINHO_IMAGEM`

#### `GRADES` ([UnitGrades.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Grades/UnitGrades.Model.pas#L13-L32))
- `GRA_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `GRA_PRO` (`INTEGER`), `GRA_VALOR` (`NUMERIC(9,2)`), `GRA_TAM` (`INTEGER` -> `TAMANHOS.TAM_CODIGO`)

#### `TAMANHOS` ([UnitTamanhos.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Tamanhos/UnitTamanhos.Model.pas#L13-L29))
- `TAM_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `TAM_DESCRICAO` (`VARCHAR(20)`), `TAM_SIGLA` (`CHAR(1)`)

#### `NIVEIS` ([UnitNiveis.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Niveis/UnitNiveis.Model.pas#L100-L127))
- `NI_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `NI_TITULO` (`VARCHAR(200)`), `NI_PRO` (`INTEGER NOT NULL REFERENCES PRODUTOS(PRO_CODIGO)`), `NI_DESCRICAO` (`VARCHAR(200)`), `NI_SELECAO_MIN` (`INTEGER`), `NI_SELECAO_MAX` (`INTEGER`)

#### `OPCOES` ([UnitNiveis.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Niveis/UnitNiveis.Model.pas#L76-L98))
- `OP_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `OP_NOME` (`VARCHAR(200)`), `OP_NI` (`INTEGER NOT NULL REFERENCES NIVEIS(NI_CODIGO)`), `OP_VALOR` (`NUMERIC(12,4)`), `OP_ATIVO` (`CHAR(1)`)

#### `ADICIONAIS` ([UnitAdicionais.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Adicionais/UnitAdicionais.Model.pas#L13-L35))
- `ADI_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `ADI_NOME` (`VARCHAR(100)`), `ADI_VALOR` (`NUMERIC(12,4)`), `ADI_ESTADO` (`VARCHAR(10)`), `ADI_G1` (`INTEGER` -> `GRUPO_1.G1_CODIGO`)

#### `UNIDADE_MED` ([UnitUnidadeMedida.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Unidade%20Medida/UnitUnidadeMedida.Model.pas#L13-L29))
- `UM_CODIGO` (`INTEGER NOT NULL`), `UM_UNIDADE` (`VARCHAR(3)`), `UM_DESCRICAO` (`VARCHAR(20)`)

#### `TOTALIZADORES` ([UnitTotalizador.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Totalizadores/UnitTotalizador.Model.pas#L13-L66))
- `TOT_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `TOT_TOTALIZADOR` (`VARCHAR(5)`), `TOT_SIT_TRIB` (`CHAR(1)`), `TOT_CST` (`VARCHAR(5)`), `TOT_ALIQUOTA` (`NUMERIC(5,2)`), `TOT_CST_PIS` (`VARCHAR(5)`), `TOT_ALIQ_PIS` (`NUMERIC(3,2)`), `TOT_CST_COFINS` (`VARCHAR(5)`), `TOT_ALIQ_COFINS` (`NUMERIC(3,2)`), `TOT_CST_IBS_CBS` (`VARCHAR(5)`), `TOT_CLASSIFICACAO_TRIB` (`VARCHAR(8)`), `TOT_ALIQ_IBS_ESTADUAL` (`NUMERIC(5,2)`), `TOT_ALIQ_IBS_MUNICIPAL` (`NUMERIC(5,2)`), `TOT_ALIQ_CBS` (`NUMERIC(5,2)`), `TOT_PERC_RED_IBS_CBS` (`NUMERIC(5,2)`)

#### `HIS_PRO` ([UnitHisPro.Model.pas](file:///F:/Projetos/FormsComuns/Classes/HisPro/UnitHisPro.Model.pas#L14-L62) — `GEN_HP`)
- `HP_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `HP_DATA` (`DATE`), `HP_PRO` (`INTEGER`), `HP_ORIGEM` (`VARCHAR(30)`), `HP_DOC` (`VARCHAR(15)`), `HP_QUANTIDADE` (`NUMERIC(9,2)`), `HP_VALORC` (`NUMERIC(9,2)`), `HP_VALORV` (`NUMERIC(9,2)`), `HP_VALORCM` (`NUMERIC(9,2)`), `HP_VALOROP` (`NUMERIC(9,2)`), `HP_VALORM` (`NUMERIC(9,2)`), `HP_TIPO` (`VARCHAR(2)` — `'E'` Entrada, `'S'` Saída), `HP_TIPO2` (`SMALLINT`), `HP_QUANTIDADEA` (`NUMERIC(9,2)`)

#### `FICHA_TECNICA` ([UnitProducao.Service.pas](file:///F:/Projetos/servidorPDV/Shared/Services/UnitProducao.Service.pas#L276-L296) — `GEN_FT`)
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `FT_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` | PK |
| `FT_TIPO_ALVO` | `VARCHAR(15) NOT NULL` | `'PRODUTO'`, `'OPCAO'` ou `'ADICIONAL'` |
| `FT_COD_ALVO` | `INTEGER NOT NULL` | PK do alvo correspondente |
| `FT_NOME` | `VARCHAR(120)` | Nome da ficha |
| `FT_RENDIMENTO` | `NUMERIC(12,4)` | Quantidade produzida por lote |
| `FT_UNIDADE_REND` | `VARCHAR(10)` | Unidade do rendimento |
| `FT_PERDA_PERC` | `NUMERIC(9,2)` | Percentual de perda (0 a 95%) |
| `FT_MARKUP_PERC` | `NUMERIC(9,2)` | Markup sugerido |
| `FT_CUSTO_INDIRETO` | `NUMERIC(12,4)` | Custos indiretos por lote |
| `FT_MODO_PREPARO` | `VARCHAR(2000)` | Modo de preparo |
| `FT_CUSTO_TOTAL` | `NUMERIC(12,4)` | Custo total do lote |
| `FT_CUSTO_UNIT` | `NUMERIC(12,4)` | Custo unitário calculado |
| `FT_ATIVO` | `CHAR(1)` | `'S'` / `'N'` |
| `FT_DATA_ATUALIZACAO` | `TIMESTAMP` | Data do último recálculo |

#### `FICHA_TECNICA_ITENS` ([UnitProducao.Service.pas](file:///F:/Projetos/servidorPDV/Shared/Services/UnitProducao.Service.pas#L303-L318) — `GEN_FTI`)
| Campo | Tipo |
| :--- | :--- |
| `FTI_CODIGO` | `INTEGER NOT NULL PRIMARY KEY` |
| `FTI_FT` | `INTEGER NOT NULL` (FK -> `FICHA_TECNICA.FT_CODIGO`) |
| `FTI_PRO_INSUMO` | `INTEGER NOT NULL` (FK -> `PRODUTOS.PRO_CODIGO`) |
| `FTI_QUANTIDADE` | `NUMERIC(12,4) NOT NULL` |
| `FTI_UNIDADE` | `VARCHAR(10) NOT NULL` |
| `FTI_FATOR_BASE` | `NUMERIC(12,6)` |
| `FTI_CUSTO_UNIT_SNAP` | `NUMERIC(12,4)` |
| `FTI_CUSTO_TOTAL` | `NUMERIC(12,4)` |
| `FTI_PERCENTUAL` | `NUMERIC(9,2)` |

---

### 6.6. Compras, Importação de NFC-e e Cadastros Gerais

#### `COMPRAS` *(SQL direto — `GEN_COM`)*
- `COM_CODIGO` (PK), `COM_VALOR`, `COM_HORA`, `COM_NATUREZA`, `COM_NF`, `COM_FOR`, `COM_OUTROS`, `COM_IPI`, `COM_DATA`, `COM_FUN`, `COM_FRETE`, `COM_ICMS`, `COM_DARF`, `COM_DATAC`, `COM_DEVOLUCAO_P`, `COM_FAT2`

#### `COM_EST` *(SQL direto — `GEN_CE`)*
- `CE_CODIGO` (PK), `CE_VALOR`, `CE_QUANTIDADE`, `CE_IPI`, `CE_PRO`, `CE_COM`, `CE_VALORC`, `CE_VALORCM`, `CE_NVALORCM`, `CE_DATA_ULT_COMPRA`

#### `PROD_FORN_MAP` ([UnitProducao.Service.pas](file:///F:/Projetos/servidorPDV/Shared/Services/UnitProducao.Service.pas#L194-L210) — `GEN_PFM`)
- `PFM_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `PFM_CNPJ_FORN` (`VARCHAR(20)`), `PFM_COD_FORN_ITEM` (`VARCHAR(60)`), `PFM_EAN` (`VARCHAR(20)`), `PFM_NOME_NF` (`VARCHAR(150)`), `PFM_PRO` (`INTEGER`), `PFM_DESTINO` (`VARCHAR(15)`), `PFM_FATOR_CONV` (`NUMERIC(12,4)`), `PFM_UNIDADE_NF` (`VARCHAR(10)`), `PFM_SUD` (`INTEGER`), `PFM_DATAU` (`TIMESTAMP`)

#### `NFCE_IMPORTACOES` ([UnitProducao.Service.pas](file:///F:/Projetos/servidorPDV/Shared/Services/UnitProducao.Service.pas#L218-L242) — `GEN_NFCE_IMP`)
- `NI_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `NI_CHAVE` (`VARCHAR(44)`), `NI_URL` (`VARCHAR(500)`), `NI_NUMERO` (`VARCHAR(20)`), `NI_SERIE` (`VARCHAR(10)`), `NI_DATA_EMISSAO` (`DATE`), `NI_DATA_IMPORT` (`TIMESTAMP`), `NI_CNPJ_EMIT` (`VARCHAR(20)`), `NI_NOME_EMIT` (`VARCHAR(120)`), `NI_FOR` (`INTEGER`), `NI_MODO` (`VARCHAR(15)`), `NI_VALOR_TOTAL` (`NUMERIC(12,2)`), `NI_VALOR_DESCONTO` (`NUMERIC(12,2)`), `NI_COM_CODIGO` (`INTEGER`), `NI_CUST_CODIGO` (`INTEGER`), `NI_FAT2_CODIGO` (`INTEGER`), `NI_CONTA` (`INTEGER`), `NI_FORMA_PGTO` (`VARCHAR(20)`), `NI_FUN` (`INTEGER`)

#### `NFCE_IMPORTACAO_ITENS` ([UnitProducao.Service.pas](file:///F:/Projetos/servidorPDV/Shared/Services/UnitProducao.Service.pas#L250-L269) — `GEN_NFCE_IMP_IT`)
- `NII_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `NII_NI` (`INTEGER NOT NULL`), `NII_COD_FORN` (`VARCHAR(60)`), `NII_EAN` (`VARCHAR(20)`), `NII_DESCRICAO` (`VARCHAR(150)`), `NII_QTD_NF` (`NUMERIC(12,4)`), `NII_UNIDADE_NF` (`VARCHAR(10)`), `NII_VLR_UNIT_NF` (`NUMERIC(12,4)`), `NII_VLR_TOTAL` (`NUMERIC(12,2)`), `NII_DESTINO` (`VARCHAR(15)`), `NII_PRO` (`INTEGER`), `NII_FATOR_CONV` (`NUMERIC(12,4)`), `NII_QTD_ESTOQUE` (`NUMERIC(12,4)`), `NII_CUSTO_UNIT_ESTOQUE` (`NUMERIC(12,4)`)

#### `CLIENTES` ([UnitClientes.Model.pas](file:///F:/Projetos/servidorPDV/Shared/Model/Clientes/UnitClientes.Model.pas#L14-L170))
- `CLI_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `CLI_NOME` (`VARCHAR(50)`), `CLI_ENDERECO` (`VARCHAR(50)`), `CLI_BAIRRO` (`VARCHAR(30)`), `CLI_CIDADE` (`VARCHAR(40)`), `CLI_CEP` (`VARCHAR(9)`), `CLI_UF` (`VARCHAR(2)`), `CLI_FONE` (`VARCHAR(14)`), `CLI_EMAIL` (`VARCHAR(100)`), `CLI_DATAC` (`TIMESTAMP`), `CLI_DATAU` (`TIMESTAMP`), `CLI_TIPO` (`VARCHAR(9)`), `CLI_CELULAR` (`VARCHAR(14)`), `CLI_ENDCORRESP` (`VARCHAR(50)`), `CLI_OBS` (`VARCHAR(250)`), `CLI_CNPJ_CPF` (`VARCHAR(18)`), `CLI_SITUACAO` (`VARCHAR(15)`), `CLI_PLANO` (`SMALLINT`), `CLI_LIMITE` (`NUMERIC(9,2)`), `CLI_DATANASC` (`DATE`), `CLI_RG` (`VARCHAR(18)`), `CLI_PAI` (`VARCHAR(50)`), `CLI_MAE` (`VARCHAR(50)`), `CLI_FIDELIDADE` (`VARCHAR(15)`), `CLI_DESCONTO` (`NUMERIC(3,2)`), `CLI_CONJUGE` (`VARCHAR(50)`), `CLI_INADIMPLENCIA` (`SMALLINT`), `CLI_INSC_ESTADUAL` (`VARCHAR(20)`), `CLI_INSC_MUNICIPAL` (`VARCHAR(20)`), `CLI_COD_PAIS` (`INTEGER`), `CLI_SUFRAMA` (`VARCHAR(9)`), `CLI_NUMERO` (`VARCHAR(10)`), `CLI_COMPLEMENTO` (`VARCHAR(50)`), `CLI_CLASSIFICACAO` (`FLOAT`), `CLI_NOTA` (`VARCHAR(6)`), `CLI_CLASSIFICACAO2` (`FLOAT`), `CLI_DESCONTAR` (`VARCHAR(4)`), `CLI_CADASTRO` (`VARCHAR(15)`), `CLI_DATA_U_A` (`DATE`), `CLI_BAIRROC` (`VARCHAR(30)`), `CLI_CIDADEC` (`VARCHAR(40)`), `CLI_LIMITE_TIT` (`NUMERIC(9,2)`), `CLI_TIPO_ENTR` (`SMALLINT`), `CLI_ABC` (`VARCHAR(1)`), `CLI_ORDENA_ABC` (`SMALLINT`), `CLI_VENCIMENTO` (`DATE`), `CLI_CID` (`INTEGER`), `CLI_RAZAO_SOCIAL` (`VARCHAR(100)`), `CLI_INDIC_IE` (`CHAR(1)`), `CLI_PMR` (`INTEGER`)

#### `FORNECEDORES` ([UnitFornecedores.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Fornecedores/UnitFornecedores.Model.pas#L10-L109))
- `FOR_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `FOR_NOME` (`VARCHAR(80)`), `FOR_ENDERECO` (`VARCHAR(200)`), `FOR_BAIRRO` (`VARCHAR(30)`), `FOR_CIDADE` (`VARCHAR(40)`), `FOR_CEP` (`VARCHAR(9)`), `FOR_UF` (`VARCHAR(2)`), `FOR_FONE` (`VARCHAR(13)`), `FOR_FAX` (`VARCHAR(13)`), `FOR_CONTATO` (`VARCHAR(15)`), `FOR_EMAIL` (`VARCHAR(30)`), `FOR_DATAC` (`DATE`), `FOR_DATAU` (`DATE`), `FOR_CELULAR` (`VARCHAR(14)`), `FOR_ENDCORRESP` (`VARCHAR(50)`), `FOR_OBS` (`VARCHAR(255)`), `FOR_NOMEFANTASIA` (`VARCHAR(50)`), `FOR_CNPJ_CPF` (`VARCHAR(18)`), `FOR_INSC_ESTADUAL` (`VARCHAR(20)`), `FOR_INSC_MUNICIPAL` (`VARCHAR(20)`), `FOR_END_NUMERO` (`VARCHAR(10)`), `FOR_TIPO` (`VARCHAR(9)`), `FOR_COMPLEMENTO` (`VARCHAR(50)`), `FOR_COD_PAIS` (`INTEGER`), `FOR_SUFRAMA` (`VARCHAR(9)`), `FOR_INDIC_IE` (`CHAR(1)`), `FOR_CID` (`INTEGER`), `FOR_RAZAO_SOCIAL` (`VARCHAR(100)`), `FOR_FANTASIA` (`VARCHAR(100)`), `FOR_ESTADO` (`VARCHAR(8)`), `FOR_CRT` (`CHAR(1)`)

#### `USUARIOS` ([UnitUsuarios.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Usuarios/Model/UnitUsuarios.Model.pas#L17-L40)) & `FUNCIONARIOS` *(SQL direto)*
- **`USUARIOS`**: `USU_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `USU_LOGIN` (`VARCHAR(20)`), `USU_FUN` (`INTEGER`), `USU_SENHA` (`VARCHAR(100)`)
- **`FUNCIONARIOS`**: `FUN_CODIGO`, `FUN_NOME`, `FUN_ESTADO` (`'ATIVO'`, `'ADM'`)

#### `EMPRESA` ([UnitEmpresa.Model.pas](file:///F:/Projetos/FormsComuns/Classes/Empresa/UnitEmpresa.Model.pas#L16-L168))
- `EMP_CODIGO` (`INTEGER NOT NULL PRIMARY KEY`), `EMP_CNPJ` (`VARCHAR(18)`), `EMP_INSCEST` (`VARCHAR(20)`), `EMP_RAZAO_SOCIAL` (`VARCHAR(100)`), `EMP_MUNICIPIO` (`VARCHAR(50)`), `EMP_UF` (`CHAR(2)`), `EMP_FONE` (`VARCHAR(13)`), `EMP_FAX` (`VARCHAR(13)`), `EMP_LOGRADOURO` (`VARCHAR(50)`), `EMP_NUMERO` (`VARCHAR(10)`), `EMP_COMPLEMENTO` (`VARCHAR(50)`), `EMP_BAIRRO` (`VARCHAR(30)`), `EMP_CEP` (`VARCHAR(10)`), `EMP_CONTATO` (`VARCHAR(30)`), `EMP_CODMUN_IBGE` (`VARCHAR(10)`), `EMP_CODUF_IBGE` (`VARCHAR(10)`), `EMP_FANTASIA` (`VARCHAR(100)`), `EMP_CRT` (`VARCHAR(2)`), `EMP_SUFRAMA` (`VARCHAR(9)`), `EMP_PERFIL` (`VARCHAR(1)`), `EMP_ATIVIDADE` (`VARCHAR(1)`), `EMP_EMAIL` (`VARCHAR(50)`), `EMP_LICENCA_DLL_NFE` (`VARCHAR(200)`), `EMP_TITULO1`..`EMP_TITULO3` (`VARCHAR(100)`), `EMP_INSCMUN` (`VARCHAR(20)`), `EMP_LICENCA` (`VARCHAR(20)`), `EMP_RNTRC` (`VARCHAR(10)`), `EMP_LICENCA_DLL_MDF` (`VARCHAR(200)`), `EMP_ID_CSC` (`VARCHAR(10)`), `EMP_CSC` (`VARCHAR(50)`), `EMP_TIPO_ATIVIDADE` (`VARCHAR(2)`), `EMP_IND_NAT_PJ` (`VARCHAR(2)`), `EMP_LOGO` (`VARCHAR(1000)`), `EMP_CNAE` (`VARCHAR(10)`)

---

## 7. Mapa de Endpoints da API (Referência para Reimplementação)

| Módulo | Endpoints Principais |
| :--- | :--- |
| **Mesas** | `GET /v1/mesas`, `GET /v1/mesas/:codigo`, `GET /v1/mesas/:codigo/fichas`, `POST /v1/mesas`, `PUT /v1/mesas/:codigo`, `POST /v1/mesas/:codigo/status/:status` |
| **Comandas** | `GET /v1/comandas`, `GET /v1/comandas/:codigo`, `GET /v1/comandas/item/:codigo`, `POST /v1/comandas`, `PUT /v1/comandas/:codigo`, `PUT /v1/comandas/:codigo/encerrar`, `PUT /v1/comandas/:codigo/status/:status`, `DELETE /v1/comandas/:codigo/itens`, `DELETE /v1/comandas/:codigo/complementos` |
| **Vendas** | `GET /v1/vendas`, `GET /v1/vendas/:id`, `POST /v1/vendas`, `PUT /v1/vendas`, `DELETE /v1/vendas/:id` |
| **Caixa / Fluxo** | `GET /v1/caixa/status`, `POST /v1/caixa/abrir`, `POST /v1/caixa/fechar`, `GET /v1/fluxo-caixa`, `POST /v1/fluxo-caixa/lancamentos` |
| **Despesas** | `GET /v1/despesas/subdespesas`, `POST /v1/despesas` |
| **Produtos / Cardápio** | `GET /v1/produtos`, `GET /v1/produtos/:codigo`, `GET /v1/produtos/:codigo/niveis`, `GET /v1/produtos/:codigo/foto`, `GET /v1/produtos/grades/:codigo`, `GET /v1/produtos/grades/:codigo/:tamanho`, `GET /v1/categorias`, `GET /v1/categorias/:codigo/foto`, `GET /v1/categorias/produtos/:id`, `GET /v1/complementos/:subgrupo` |
| **Admin Produtos** | `GET /v1/produtos/admin`, `POST /v1/produtos`, `PUT /v1/produtos`, `DELETE /v1/produtos/:codigo`, `GET /v1/produtos/:codigo/imagem`, `GET /v1/categorias/:codigo/imagem`, `GET /v1/contas`, `GET /v1/unidades` |
| **Estoque** | `GET /v1/estoque`, `GET /v1/estoque/:codigo/historico`, `POST /v1/estoque/:codigo/ajuste` |
| **Fichas Técnicas** | `GET /v1/fichas-tecnicas`, `GET /v1/fichas-tecnicas/alvos-disponiveis`, `GET /v1/fichas-tecnicas/:codigo`, `POST /v1/fichas-tecnicas`, `PUT /v1/fichas-tecnicas/:codigo`, `DELETE /v1/fichas-tecnicas/:codigo`, `POST /v1/fichas-tecnicas/recalcular-todas` |
| **NFC-e** | `POST /v1/nfce/parse`, `POST /v1/nfce/confirmar`, `GET /v1/nfce/historico` |
| **Clientes** | `GET /v1/clientes`, `GET /v1/clientes/:id`, `GET /v1/clientes/:id/credito`, `POST /v1/clientes`, `PUT /v1/clientes`, `DELETE /v1/clientes/:id` |
| **Relatórios** | `GET /v1/relatorios/resumo`, `GET /v1/relatorios/vendas-analitico` |
| **Empresa / Auth / Utilitários** | `GET/POST/PUT/DELETE /v1/empresa`, `GET /v1/usuarios`, `GET /v1/usuarios/:id`, `POST /v1/login`, `POST /v1/usuarios/:id/permissoes`, `GET/POST/PUT /v1/controle_senhas`, `POST /v1/gera_codigo`, `POST /v1/incrementa_generator`, `POST /v1/dataset` |
