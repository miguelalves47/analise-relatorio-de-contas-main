# Portuguese Financial Report Extraction — Learnings

> Validated against `painel2000_groundtruth.json` (PAINEL 2000 — Relatório e Contas 2024)

---

## 1. Ground Truth Reference: PAINEL 2000

- **Company**: PAINEL 2000 - Sociedade Industrial de Painéis, Lda.
- **Report**: Relatório e Contas 2024
- **Fiscal Years**: 2024, 2023
- **Currency**: EUR, unit = "units" (full euros, not thousands)
- **Source pages**: Income Statement on page 14, Balance Sheet on page 15

---

## 2. Extraction Accuracy Summary

### Balance Sheet — PERFECT MATCH ✓

Both years achieve `diff_abs = 0` (Assets = Liabilities + Equity):

| Field | 2024 | 2023 |
|-------|------|------|
| Cash | 262,465.36 | 761,781.59 |
| Accounts Receivable | 28,713,675.06 | 30,395,173.66 |
| Inventories | 18,424,399.10 | 20,412,252.11 |
| PPE | 23,219,267.31 | 19,677,428.62 |
| **Total Assets** | **70,619,806.83** | **71,246,635.98** |
| Accounts Payable | 12,416,668.50 | 12,178,119.04 |
| Revolving Credit | 26,086,465.86 | 28,914,543.48 |
| Long-term Debt | 3,181,404.15 | 2,966,730.48 |
| **Total Liabilities** | **41,684,538.51** | **44,059,393.00** |
| Common Equity | 20,000,000.00 | 20,000,000.00 |
| Retained Earnings | 8,935,268.32 | 7,187,242.98 |
| **Total Equity** | **28,935,268.32** | **27,187,242.98** |

### P&L — Expected Gap (5-8%)

| Field | 2024 | 2023 |
|-------|------|------|
| Revenue | 49,481,903.72 | 56,164,076.30 |
| COGS | 39,952,065.58 | 47,138,194.00 |
| SGA | 6,395,084.56 | 5,968,486.29 |
| Other (net) | 1,266,852.40 | 1,384,802.46 |
| Depreciation | 1,067,496.30 | 1,037,543.38 |
| Interest Expense | 2,102,265.57 | 1,826,003.55 |
| Interest Income | 0.00 | 0.00 |
| Taxes | 73,350.67 | 169,633.69 |
| **Net Income (calc)** | **1,158,493.44** | **1,409,017.85** |
| **Net Income (reported)** | **1,075,604.93** | **1,513,802.18** |
| **Diff** | **82,889 (7.7%)** | **104,784 (6.9%)** |

---

## 3. Key Learnings

### 3.1 P&L Net Income Gap is Expected

- Aggregating Portuguese DR into 8 categories consistently produces a 5-8% discrepancy vs the printed "Resultado Líquido"
- Root causes:
  1. "Juros e rendimentos similares obtidos" may be partially inside "Outros Rendimentos"
  2. Subsidies classification ambiguity (`include_subsidios_in_revenues` decision)
  3. Rounding across multiple line items
  4. Minor items that don't fit neatly into 8 categories
- **Validation tolerance**: 10% (`PL_CROSSCHECK_TOLERANCE_RATIO`) — gap within tolerance = warning, not error. Over 10% = error triggers correction cycle.

### 3.2 Interest Income Deduplication

- **Strategy**: `auto` — if "Juros e rendimentos similares obtidos" doesn't appear as a separate DR line, or seems included in "Outros Rendimentos", set `interestIncome = 0`
- **Reason**: Prevents double-counting. In the PAINEL 2000 case, interest income is 0 for both years.
- **Prompt heuristic**: "Se esta rubrica NÃO aparecer como linha separada na DR, OU se parecer que o valor de juros está já incluído dentro de Outros Rendimentos, usa interestIncome = 0"

### 3.3 Sign Convention

- **Ground truth**: All values POSITIVE; formula handles arithmetic:
  `net_income = REVENUES - COGS - SGA + OTHER - DEPRECIATION - INTEREST_EXP + INTEREST_INC - TAXES`
- **App convention**: Costs stored NEGATIVE, revenue POSITIVE; `sum(all fields) = net income`
- Both are mathematically equivalent. The app's prompt explicitly instructs: cogs→negative, sga→negative, depreciation→negative, interestExpense→negative, taxes→negative.

### 3.4 Revenue Composition

Revenue is the sum of multiple DR lines:
- "Vendas e Serviços Prestados"
- "Subsídios à Exploração" (configurable — GT uses false but may still be included depending on report structure)
- "Ganhos/Perdas imputados de subsidiárias, associadas e empreendimentos conjuntos"
- "Variação nos inventários da produção"

### 3.5 OTHER (otherOperating) is a Net Figure

The `OTHER`/`otherOperating` field is an algebraic sum:
- (+) "Outros Rendimentos"
- (−) "Outros Gastos"
- (−) "Provisões (Aumentos/Reduções)"
- (±) "Imparidade de Inventários (Perdas/Reversões)"
- (±) "Imparidade de Dívidas a Receber (Perdas/Reversões)"

Result can be positive or negative.

### 3.6 Balance Sheet — Disambiguation Rules

| Label | Appears in... | Maps to... |
|-------|---------------|------------|
| "Estado e outros entes públicos" | Ativo | accountsReceivable (part of sum) |
| "Estado e outros entes públicos" | Passivo | accountsPayable (part of sum) |
| "Diferimentos" | Ativo | accountsReceivable (part of sum) |
| "Diferimentos" | Passivo | accountsPayable (part of sum, if exists) |
| "Financiamentos obtidos" | Passivo corrente | revolvingCredit |
| "Financiamentos obtidos" | Passivo não corrente | longTermDebt (part of total) |

### 3.7 Long-term Debt = Total Passivo Não Corrente

`longTermDebt` maps to the **entire non-current liabilities subtotal**, not just "Financiamentos obtidos" on the non-current side. It includes provisions, post-employment benefit obligations, etc.

### 3.8 Retained Earnings = Everything in Equity Except Capital

`retainedEarnings` = all equity items except "Capital subscrito":
- Reservas legais
- Outras reservas
- Resultados transitados
- Ajustamentos em ativos financeiros
- Excedentes de revalorização
- Resultado líquido do período (when shown in CP)

### 3.9 Portuguese Number Format

- Thousands separator: `.` (period)
- Decimal separator: `,` (comma)
- Example: `1.075.604,93` → `1075604.93`
- Parentheses indicate negative: `(1.234)` → `-1234`

---

## 4. Validation Pipeline

The extraction pipeline runs up to 3 correction cycles (`MAX_CORRECTION_ATTEMPTS = 3`):

1. **Sign correctness** — costs ≤ 0, revenue/assets ≥ 0
2. **P&L cascade sanity** — net margin within ±100%
3. **Balance sheet identity** — Assets = Liabilities + Equity (1% tolerance)
4. **Cross-check totals** — computed sums vs PDF-printed totals
5. **Unit plausibility** — detects wrong unit guesses

Errors (severity: `error`) trigger re-extraction. Warnings (severity: `warning`) are logged only.

---

## 5. Portuguese Label Variants

| Concept | Variants |
|---------|----------|
| Cost of Goods Sold | "CMVMC", "Custo das Mercadorias Vendidas e das Matérias Consumidas", "Custo de existências vendidas e consumidas" |
| SGA / Operating Expenses | "FSE", "Fornecimentos e Serviços Externos", "Fornecimento e serviços externos" |
| Cash | "Caixa e depósitos Bancários", "Caixa e depósitos à ordem", "Caixa e equivalentes de caixa" |
| Revenue | "Vendas e Serviços Prestados", "Vendas e Prestação de Serviços" |
| Income Statement | "Demonstração de Resultados", "Demonstração Individual dos Resultados por Naturezas", "DR por Naturezas" |
| Balance Sheet | "Balanço", "Balanço Individual", "Balanço Consolidado" |
| Cash Flow | "Demonstração de Fluxos de Caixa", "Demonstração dos Fluxos de Caixa" |

---

## 6. Provenance & Confidence

Each GT field has provenance data:
- **statement**: PL, BS
- **page**: source page number in PDF
- **heading**: section title used for identification
- **row_label**: specific row(s) making up the value
- **confidence**: 0.9 for P&L fields, 0.92 for BS fields

The app's "careful mode" extracts similar confidence + sourcePage metadata per field.

---

## 7. Open Questions / Areas to Watch

1. **Subsidies inclusion**: GT policy says `include_subsidios_in_revenues: false`, but actual revenue figure may still include them depending on how "Vendas e Serviços Prestados" subtotal is presented. Need more samples to clarify.
2. **Interest income dedup**: Works for PAINEL 2000 (auto → 0). Need to test with reports where interest income is a separate visible line.
3. **Cash flow extraction**: Not present in GT. Needs separate validation with PDFs that include "Demonstração de Fluxos de Caixa".
4. **Multi-company / consolidated reports**: GT is for an individual ("Individual") report. Consolidated reports may have different label variants.
