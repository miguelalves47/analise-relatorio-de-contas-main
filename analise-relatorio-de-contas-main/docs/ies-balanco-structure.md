# IES 04-A — Balanço Structure Reference

Source: IES form 04-A, page 5.  
Two value columns: **N** (current period, col 1) and **N-1** (previous period, col 2).  
Applicability codes: **(N)** Normal SNC · **(S)** Small entities · **(M)** Micro-entities

Every line that carries a value in the IES must be represented in the webapp.  
63 rows total (61 coded rows + 2 section-header rows without a code).

---

## ACTIVO

### Activo Não Corrente

| Código | Designação | Aplicável a |
|--------|-----------|-------------|
| A5101 | Activos fixos tangíveis | N, S, M |
| A5102 | Propriedades de investimento | N, S |
| A5103 | Goodwill | N, S |
| A5104 | Activos intangíveis | N, S, M |
| A5105 | Activos biológicos | N, S |
| A5106 | Participações financeiras - método da equivalência patrimonial | N, S |
| A5107 | Participações financeiras - outros métodos | N, S |
| A5108 | Accionistas/Sócios | N, S, M |
| A5109 | Outros activos financeiros | N, S |
| A5110 | Activos por impostos diferidos | N, S |
| A5111 | Investimentos financeiros *(uso exclusivo S, M)* | S, M |
| **A5112** | **SOMA** = A5101 + … + A5111 | |

> **A5111** is only applicable to small entities (S) and micro-entities (M).  
> Normal entities (N) use A5106 and A5107 instead of A5111.

### Activo Corrente

| Código | Designação | Aplicável a |
|--------|-----------|-------------|
| A5113 | Inventários | N, S, M |
| A5114 | Activos biológicos | N, S |
| A5115 | Clientes | N, S, M |
| A5116 | Adiantamentos a fornecedores | N, S |
| A5117 | Estado e outros entes públicos | N, S, M |
| A5118 | Accionistas/Sócios | N, S |
| A5119 | Outras contas a receber | N, S |
| A5120 | Diferimentos | N, S, M |
| A5121 | Activos financeiros detidos para negociação | N, S |
| A5122 | Outros activos financeiros | N, S |
| A5123 | Activos não correntes detidos para venda | N, S |
| A5124 | Outros activos correntes | M |
| A5125 | Caixa e depósitos bancários | N, S, M |
| **A5126** | **SOMA** = A5113 + … + A5125 | |

### Total do Activo

| Código | Designação | Fórmula |
|--------|-----------|---------|
| **A5127** | **TOTAL DO ACTIVO** | A5112 + A5126 |

---

## CAPITAL PRÓPRIO E PASSIVO

### Capital Próprio

| Código | Designação | Aplicável a |
|--------|-----------|-------------|
| A5128 | Capital realizado | N, S, M |
| A5129 | Acções (quotas) próprias | N, S |
| A5130 | Outros instrumentos de capital próprio | N, S, M |
| A5131 | Prémios de emissão | N, S |
| A5132 | Reservas legais | N, S, M |
| A5133 | Outras reservas | N, S, M |
| A5134 | Resultados transitados | N, S, M |
| A5135 | Ajustamentos em activos financeiros | N, S |
| A5136 | Excedentes de revalorização | N, S |
| A5137 | Outras variações no capital próprio | N, S, M |
| **A5138** | **SOMA** = A5128 + … + A5137 | |
| A5139 | Resultado líquido do período | N, S, M |
| A5140 | Dividendos antecipados | N, S, M |
| **A5141** | **TOTAL DO CAPITAL PRÓPRIO** | A5138 + A5139 − A5140 |

> **A5140 Dividendos antecipados** is subtracted when computing the total  
> (A5141 = A5138 + A5139 − A5140).

### Passivo Não Corrente

| Código | Designação | Aplicável a |
|--------|-----------|-------------|
| A5142 | Provisões | N, S, M |
| A5143 | Financiamentos obtidos | N, S, M |
| A5144 | Responsabilidades por benefícios pós-emprego | N, S |
| A5145 | Passivos por impostos diferidos | N, S |
| A5146 | Outras contas a pagar | N, S, M |
| **A5147** | **SOMA** = A5142 + … + A5146 | |

### Passivo Corrente

| Código | Designação | Aplicável a |
|--------|-----------|-------------|
| A5148 | Fornecedores | N, S, M |
| A5149 | Adiantamentos de clientes | N, S |
| A5150 | Estado e outros entes públicos | N, S, M |
| A5151 | Accionistas/Sócios | N, S |
| A5152 | Financiamentos obtidos | N, S |
| A5153 | Outras contas a pagar | N, S |
| A5154 | Diferimentos | N, S, M |
| A5155 | Passivos financeiros detidos para negociação | N, S |
| A5156 | Outros passivos financeiros | N, S |
| A5157 | Passivos não correntes detidos para venda | N, S |
| A5158 | Outros passivos correntes | M |
| **A5159** | **SOMA** = A5148 + … + A5158 | |

### Totais do Passivo e Global

| Código | Designação | Fórmula |
|--------|-----------|---------|
| **A5160** | **TOTAL DO PASSIVO** | A5147 + A5159 |
| **A5161** | **TOTAL DO CAPITAL PRÓPRIO E DO PASSIVO** | A5141 + A5160 |

---

## Identidades de Validação

| Verificação | Fórmula | Tolerância |
|-------------|---------|-----------|
| Balanço equilibrado | A5127 = A5161 | 0 (exact) |
| Total Activo | A5112 + A5126 = A5127 | 0 (exact) |
| Subtotal Capital Próprio | A5138 + A5139 − A5140 = A5141 | 0 (exact) |
| Total Passivo | A5147 + A5159 = A5160 | 0 (exact) |
| Capital Próprio + Passivo | A5141 + A5160 = A5161 | 0 (exact) |

---

## Mapeamento para Campos Agregados (Webapp)

The webapp stores 9 aggregated numeric fields derived from the IES codes.  
These aggregated fields are used for KPI cards, charts, and Excel export.

| Campo webapp | Origem IES | Notas |
|---|---|---|
| `ppe` | A5112 | Total do Activo Não Corrente inteiro |
| `inventories` | A5113 + A5114 | Inventários + Activos biológicos correntes |
| `cash` | A5125 | Caixa e depósitos bancários |
| `accountsReceivable` | A5126 − A5125 − A5113 − A5114 | Restante do Activo Corrente |
| `commonEquity` | A5128 | Capital realizado apenas |
| `retainedEarnings` | A5141 − A5128 | Tudo o resto do Capital Próprio (inclui A5139 Resultado líquido) |
| `longTermDebt` | A5147 | Total do Passivo Não Corrente inteiro |
| `revolvingCredit` | A5152 | Financiamentos obtidos correntes |
| `accountsPayable` | A5159 − A5152 | Restante do Passivo Corrente |

Cross-check totals read directly from the PDF (not derived):

| Campo webapp | Origem IES |
|---|---|
| `totalAssets` | A5127 |
| `totalEquity` | A5141 |
| `totalLiabilities` | A5160 |

---

## Notas de Desambiguação

Labels that appear in more than one section must be resolved by section context, not by label alone.

| Label | Código(s) | Secção | Campo webapp |
|-------|-----------|--------|-------------|
| Estado e outros entes públicos | A5117 | Activo corrente | `accountsReceivable` |
| Estado e outros entes públicos | A5150 | Passivo corrente | `accountsPayable` |
| Accionistas/Sócios | A5108 | Activo não corrente | `ppe` (via A5112) |
| Accionistas/Sócios | A5118 | Activo corrente | `accountsReceivable` |
| Accionistas/Sócios | A5151 | Passivo corrente | `accountsPayable` |
| Activos biológicos | A5105 | Activo não corrente | `ppe` (via A5112) |
| Activos biológicos | A5114 | Activo corrente | `inventories` |
| Diferimentos | A5120 | Activo corrente | `accountsReceivable` |
| Diferimentos | A5154 | Passivo corrente | `accountsPayable` |
| Financiamentos obtidos | A5143 | Passivo não corrente | `longTermDebt` |
| Financiamentos obtidos | A5152 | Passivo corrente | `revolvingCredit` |
| Outras contas a pagar | A5146 | Passivo não corrente | `longTermDebt` (via A5147) |
| Outras contas a pagar | A5153 | Passivo corrente | `accountsPayable` |

---

## Vista Detalhada na Webapp (BalancoTab.vue)

All 63 rows are stored in `detailedBalanceSheet: IesDetailRow[]` on the analysis record.  
Rows with no value for either period are hidden in the UI (`rowHasValue` guard).

Each row has one of four display types:

| Tipo | Código presente | Estilo na UI |
|------|----------------|-------------|
| `section` | — (sem código) | Cabeçalho de secção, fundo suave |
| `item` | A5101–A5158 (linhas individuais) | Recuado, valor em muted, prefixo A-code |
| `subtotal` | A5112, A5126, A5138, A5147, A5159 | Semi-negrito, recuo médio |
| `total` | A5127, A5141, A5160, A5161 | Negrito, fundo destacado |

When `detailedBalanceSheet` is present, the webapp renders the full 63-row IES view.  
When absent (non-IES PDFs parsed via OpenAI), it falls back to a simplified 4-row-per-section view.
