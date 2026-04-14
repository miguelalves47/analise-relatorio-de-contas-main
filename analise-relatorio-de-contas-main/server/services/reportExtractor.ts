import type { DoclingPage, DoclingResult } from '~~/server/services/docling-parser'
import type { ParsedPage } from '~~/server/services/pdf-renderer'
import type { FinancialReportData, YearCrossCheckTotals, YearFinancialData } from '~~/server/types/financial-report'
import { coerceNumericFields } from '~~/server/lib/numberSanitize'
import { formatDoclingTablesForPrompt } from '~~/server/services/docling-parser'
import { ExtractionLogger } from '~~/server/services/extractionLogger'
import { tryExtractIesBalanceSheet } from '~~/server/services/iesParser'
import { getOpenAIClient } from '~~/server/services/openai'

// Common numeric field names to coerce after parsing LLM JSON outputs
const NUMERIC_FIELDS = [
  'revenue',
  'cogs',
  'sga',
  'otherOperating',
  'depreciation',
  'interestExpense',
  'interestIncome',
  'taxes',
  'cash',
  'accountsReceivable',
  'inventories',
  'ppe',
  'accountsPayable',
  'revolvingCredit',
  'longTermDebt',
  'commonEquity',
  'retainedEarnings',
  'capex',
  'dividends',
  'cashBeginning',
  'totalAssets',
  'totalLiabilities',
  'totalEquity',
  'netIncome',
]

/**
 * Three-phase extraction pipeline with per-statement focused calls:
 *
 * Phase 1: Page identification + classification (gpt-4o-mini, detail:low)
 *   Classifies pages as: incomeStatement, balanceSheet, cashFlow, or irrelevant.
 *   Much higher TPM limits (200K+ vs 30K), 60x cheaper.
 *
 * Phase 2: Per-statement extraction (gpt-4o, detail:high, temperature:0)
 *   Three separate focused API calls — one per financial statement.
 *   Each call only sees the relevant pages and a focused prompt.
 *   Includes chain-of-thought transcription before mapping.
 *
 * Phase 3: Validation + self-correction (up to 3 attempts)
 */
const IDENTIFICATION_MODEL = 'gpt-4o-mini'
const EXTRACTION_MODEL = 'gpt-4o'

/** Max correction attempts before accepting the data as-is */
const MAX_CORRECTION_ATTEMPTS = 3

/**
 * Max pages per identification batch. Kept small to avoid TPM limits
 * on low-tier OpenAI plans. At detail:'low' (85 tokens/image),
 * 20 pages ≈ 1,700 image tokens per batch — safe for any tier.
 */
const IDENTIFICATION_BATCH_SIZE = 20

/** Tolerance for accounting identity checks (allows rounding errors) */
const TOLERANCE_RATIO = 0.01 // 1%

/**
 * Looser tolerance for P&L net income cross-check.
 * Portuguese DR aggregation into 8 categories often leaves a 5-8% gap
 * due to items like interest income embedded in "Outros Rendimentos",
 * subsidies classification, and rounding across multiple line items.
 */
const PL_CROSSCHECK_TOLERANCE_RATIO = 0.10 // 10%

/** Additional prompt suffix for careful mode — requests confidence + source pages */
const CONFIDENCE_PROMPT_SUFFIX = `

MODO CUIDADOSO — CONFIANÇA E FONTE:
Para além do JSON habitual, devolve também estes campos adicionais:

"confidence": {
  "currentYear": {
    "<campo>": { "level": "high" | "medium" | "low", "sourcePage": <número da página do PDF> },
    ...para cada campo
  },
  "previousYear": { ...mesma estrutura... }
}

Critérios de confiança:
- "high": valor claramente visível e inequívoco na demonstração financeira
- "medium": valor encontrado mas com alguma ambiguidade (nome da rubrica ligeiramente diferente, valor calculado a partir de subtotais)
- "low": valor inferido, estimado, ou não encontrado diretamente na demonstração financeira

O número da página (sourcePage) deve corresponder ao número real da página no PDF, não ao índice da imagem.`

// ── Per-statement extraction prompts ──

const NUMBER_FORMAT_INSTRUCTIONS = `
FORMATO DE NÚMEROS PORTUGUESES:
- Os relatórios portugueses tipicamente usam "." como separador de milhares e "," como separador decimal, MAS muitas extrações OCR podem inserir espaços (incluindo NBSP) como separadores de milhares.
- Aceita e trata espaços (e NBSP/thin-space) ou pontos como separadores de milhares; converte a vírgula decimal para ponto: por exemplo, "49 177 504,43" → 49177504.43, "1.075.604,93" → 1075604.93.
- Parênteses indicam negativo: "(1.234)" → -1234.

PROCEDIMENTO OBRIGATÓRIO — TRANSCRIÇÃO ANTES DE MAPEAMENTO:
1. PRIMEIRO: transcreve no campo "_transcription" TODAS as linhas e valores que vês na tabela, copiando EXATAMENTE o que está escrito (incluindo espaços/pontos/virgulas)
2. DEPOIS: mapeia os valores transcritos para os campos JSON pedidos, aplicando a conversão de formato (ver exemplos acima)
3. Esta transcrição é OBRIGATÓRIA — serve como prova e verificação

COLUNAS e MAPEAMENTO EXPLÍCITO:
- As tabelas financeiras portuguesas tipicamente têm 2 colunas numéricas: a PRIMEIRA coluna numérica corresponde ao ano corrente (currentYear) e a SEGUNDA coluna numérica corresponde ao ano anterior (previousYear).
- Se uma linha só tem um número, assume que o número corresponde ao ano corrente, a menos que o cabeçalho explicite o contrário. Se um valor não existir para um ano, devolve null para esse campo.

UNIDADE:
- Verifica o cabeçalho/rodapé da tabela para a unidade: "Valores expressos em euros", "em milhares de euros", "(em milhares)", etc.
- Se em milhares, unit = "thousands" e os números JÁ estão em milhares — transcreve-os como estão
- Se nenhuma indicação, assume "units" (euros)
- Se em milhões, unit = "millions"`

const INCOME_STATEMENT_PROMPT = `És um analista financeiro especializado em relatórios anuais portugueses (SNC).

Extrai APENAS os dados da DEMONSTRAÇÃO DE RESULTADOS das páginas fornecidas.
Procura secções com títulos como: "Demonstração de Resultados", "Demonstração Individual dos Resultados por Naturezas", "Demonstração dos Resultados por Naturezas".
${NUMBER_FORMAT_INSTRUCTIONS}

MAPEAMENTO (com variantes de rótulos portugueses):

revenue = Soma de:
  + "Vendas e Serviços Prestados" (ou "Vendas e Prestação de Serviços", ou "Vendas" + "Prestação de Serviços" se separadas)
  + "Subsídios à Exploração" (se existir)
  + "Ganhos/Perdas imputados de subsidiárias, associadas e empreendimentos conjuntos"
  + "Variação nos inventários da produção"
  TODOS POSITIVOS. Se alguma destas rubricas não existir, ignora-a (não uses null, apenas não somes).

cogs = "Custo das Mercadorias Vendidas e das Matérias Consumidas" (ou "CMVMC", "Custo de existências vendidas e consumidas")
  → NEGATIVO

sga = Soma de:
  "Fornecimentos e Serviços Externos" (ou "Fornecimento e serviços externos", "FSE")
  + "Gastos com o Pessoal"
  → NEGATIVO (soma os dois valores absolutos e aplica sinal negativo)

otherOperating = Soma algébrica de:
  + "Outros Rendimentos" (POSITIVO)
  - "Outros Gastos" (NEGATIVO)
  - "Provisões (Aumentos/Reduções)" (NEGATIVO)
  + "Imparidade de Inventários (Perdas/Reversões)" (sinal conforme relatório)
  + "Imparidade de Dívidas a Receber (Perdas/Reversões)" (sinal conforme relatório)
  O resultado pode ser positivo ou negativo.

depreciation = "Gastos/Reversões de depreciação e de amortização" → NEGATIVO

interestExpense = "Juros e gastos similares suportados" → NEGATIVO

interestIncome = "Juros e rendimentos similares obtidos" → POSITIVO
  HEURÍSTICA IMPORTANTE: Se esta rubrica NÃO aparecer como linha separada na DR, OU se parecer que o valor de juros está já incluído dentro de "Outros Rendimentos", usa interestIncome = 0 para evitar contagem dupla.

taxes = "Imposto sobre o rendimento do período" → NEGATIVO

FÓRMULA DE VERIFICAÇÃO:
revenue + cogs + sga + otherOperating + depreciation + interestExpense + interestIncome + taxes ≈ Resultado Líquido do período

NOTA: É normal haver uma pequena diferença (até ~5-8%) entre o resultado calculado e o reportado, porque o modelo agrupa itens. O importante é que CADA valor individual esteja correto. Não ajustes artificialmente nenhum valor para forçar a igualdade.

Devolve JSON:
{
  "_transcription": "Lista COMPLETA de TODAS as linhas e valores que vês na Demonstração de Resultados, no formato original português (incluindo separadores de milhares e decimais)",
  "companyName": "string",
  "fiscalYear": number,
  "currency": "EUR",
  "unit": "thousands" | "millions" | "units",
  "currentYear": { "revenue": number, "cogs": number, "sga": number, "otherOperating": number, "depreciation": number, "interestExpense": number, "interestIncome": number, "taxes": number },
  "previousYear": { ...mesma estrutura... },
  "crossCheck": {
    "currentYear": { "netIncome": <"Resultado Líquido do Período" lido DIRETAMENTE do PDF — NÃO calculado> },
    "previousYear": { "netIncome": <idem> }
  }
}`

const BALANCE_SHEET_PROMPT = `És um analista financeiro especializado em relatórios anuais portugueses (SNC).

Extrai APENAS os dados do BALANÇO das páginas fornecidas.
Procura secções com títulos como: "Balanço", "Balanço Individual", "Balanço Consolidado", "04-A BALANÇO".
${NUMBER_FORMAT_INSTRUCTIONS}

FORMATOS CONHECIDOS:
Este documento pode ser um relatório anual SNC (formato livre) OU o formulário IES (tabela com códigos A5101–A5161).
Em ambos os casos, aplica as mesmas regras de mapeamento abaixo.

ESTRATÉGIA OBRIGATÓRIA — LÊ ANTES DE MAPEAR:
O Balanço tem SEMPRE linhas de subtotal claramente marcadas (ex: "TOTAL DO ATIVO", "SOMA", "Total do Ativo não corrente", "Total do Ativo corrente", "TOTAL DO PASSIVO", "TOTAL DO CAPITAL PRÓPRIO").
Usa estas linhas de subtotal como ÂNCORAS e faz os mapeamentos de forma que as somas batem com esses subtotais.

MAPEAMENTO DO ATIVO (todos POSITIVOS):

cash = "Caixa e depósitos Bancários" / "Caixa e depósitos à ordem" / "Caixa e equivalentes de caixa"
  (IES: A5125)

inventories = "Inventários" + "Activos biológicos correntes" (se existir na secção corrente)
  (IES: A5113 + A5114)

accountsReceivable = TODOS os ativos correntes EXCETO cash e inventories.
  FÓRMULA OBRIGATÓRIA: accountsReceivable = Total Ativo Corrente − cash − inventories
  Onde "Total Ativo Corrente" é a linha "SOMA" ou subtotal da secção Ativo corrente no PDF.
  Inclui (se existirem): Clientes (A5115), Adiantamentos a fornecedores (A5116),
  Estado e outros entes públicos do ATIVO (A5117), Accionistas/sócios do ATIVO (A5118),
  Outras contas a receber / Outros Créditos a receber / Créditos a receber (A5119),
  Diferimentos do ativo corrente (A5120), Activos financeiros detidos para negociação (A5121),
  Outros activos financeiros correntes (A5122), Activos não correntes detidos para venda (A5123),
  Outros activos correntes (A5124).
  AVISO: Se somar as rubricas individuais não der o mesmo que a fórmula, usa a fórmula.

ppe = TODOS os ativos NÃO CORRENTES.
  FÓRMULA OBRIGATÓRIA: ppe = Total Ativo NÃO Corrente (linha "SOMA" ou subtotal da secção Ativo não corrente).
  Inclui (se existirem): Activos fixos tangíveis (A5101), Propriedades de investimento (A5102),
  Goodwill (A5103), Activos intangíveis (A5104), Activos biológicos não correntes (A5105),
  Participações financeiras — MEP (A5106), Participações financeiras — outros métodos (A5107),
  Accionistas/sócios não correntes (A5108), Outros activos financeiros não correntes (A5109),
  Activos por impostos diferidos (A5110), Investimentos financeiros (A5111).
  AVISO: Se somar as rubricas individuais der valor diferente da linha de subtotal, usa o subtotal.

VERIFICAÇÃO ATIVO: ppe + inventories + accountsReceivable + cash = "TOTAL DO ATIVO" impresso no PDF.
Se não bater, revê o cálculo de accountsReceivable e ppe usando as fórmulas acima.

MAPEAMENTO DO PASSIVO (todos POSITIVOS):

longTermDebt = Total do passivo NÃO corrente.
  FÓRMULA OBRIGATÓRIA: usa a linha "SOMA" ou subtotal do passivo não corrente diretamente.
  Inclui: Provisões (A5142), Financiamentos obtidos não correntes (A5143),
  Responsabilidades por benefícios pós-emprego (A5144), Passivos por impostos diferidos (A5145),
  Outras contas a pagar não correntes (A5146).

revolvingCredit = "Financiamentos obtidos" apenas no PASSIVO CORRENTE (curto prazo).
  (IES: A5152). NÃO somar com financiamentos não correntes.

accountsPayable = TODOS os passivos correntes EXCETO revolvingCredit.
  FÓRMULA OBRIGATÓRIA: accountsPayable = Total Passivo Corrente − revolvingCredit
  Inclui (se existirem): Fornecedores (A5148), Adiantamentos de clientes (A5149),
  Estado e outros entes públicos do PASSIVO (A5150), Accionistas/sócios do PASSIVO (A5151),
  Outras contas a pagar / Outras Dívidas a pagar (A5153), Diferimentos do passivo corrente (A5154),
  Passivos financeiros detidos para negociação (A5155), Outros passivos financeiros (A5156),
  Passivos não correntes detidos para venda (A5157), Outros passivos correntes (A5158).

NOTA CRÍTICA — "Estado e outros entes públicos": aparece DUAS VEZES no balanço.
  → Na secção ATIVO corrente → soma em accountsReceivable.
  → Na secção PASSIVO corrente → soma em accountsPayable.

VERIFICAÇÃO PASSIVO: accountsPayable + revolvingCredit + longTermDebt = "TOTAL DO PASSIVO" impresso no PDF.

MAPEAMENTO DO CAPITAL PRÓPRIO:

commonEquity = "Capital subscrito" / "Capital social" / "Capital realizado" — APENAS esta rubrica.
  (IES: A5128)

retainedEarnings = Total Capital Próprio − commonEquity.
  Inclui TUDO o resto: Acções próprias (negativo, A5129), Outros instrumentos de capital (A5130),
  Prémios de emissão (A5131), Reservas legais (A5132), Outras reservas (A5133),
  Resultados transitados (A5134, pode ser negativo), Ajustamentos em activos financeiros (A5135),
  Excedentes de revalorização (A5136), Outras variações no capital próprio (A5137),
  Resultado líquido do período (A5139 — INCLUIR SEMPRE), Dividendos antecipados (negativo, A5140).
  FÓRMULA OBRIGATÓRIA: retainedEarnings = Total Capital Próprio (A5141) − commonEquity.

VERIFICAÇÃO CAPITAL PRÓPRIO: commonEquity + retainedEarnings = "TOTAL DO CAPITAL PRÓPRIO" impresso no PDF.
VERIFICAÇÃO FINAL: Total do Ativo = Total do Passivo + Total do Capital Próprio.

Devolve JSON:
{
  "_transcription": "Lista COMPLETA de TODAS as linhas e valores que vês no Balanço, no formato original português",
  "currentYear": { "cash": number, "accountsReceivable": number, "inventories": number, "ppe": number, "accountsPayable": number, "revolvingCredit": number, "longTermDebt": number, "commonEquity": number, "retainedEarnings": number },
  "previousYear": { ...mesma estrutura... },
  "crossCheck": {
    "currentYear": { "totalAssets": <Total Ativo LIDO do PDF>, "totalLiabilities": <Total Passivo LIDO do PDF>, "totalEquity": <Total Capital Próprio LIDO do PDF> },
    "previousYear": { "totalAssets": number, "totalLiabilities": number, "totalEquity": number }
  }
}`

const CASH_FLOW_PROMPT = `És um analista financeiro especializado em relatórios anuais portugueses (SNC).

Extrai APENAS os dados da DEMONSTRAÇÃO DE FLUXOS DE CAIXA das páginas fornecidas.
Procura secções com títulos como: "Demonstração de Fluxos de Caixa", "Demonstração dos Fluxos de Caixa".
${NUMBER_FORMAT_INSTRUCTIONS}

MAPEAMENTO:
capex = "Pagamentos respeitantes a ativos fixos tangíveis" + "Pagamentos respeitantes a ativos intangíveis" + "Pagamentos respeitantes a investimentos financeiros" (se existir). SOMA dos pagamentos de investimento. → NEGATIVO

dividends = "Dividendos pagos" ou "Distribuições de dividendos" → NEGATIVO. Se não encontrado, usa 0.

cashBeginning = "Caixa e seus equivalentes no início do período" → normalmente POSITIVO

Devolve JSON:
{
  "_transcription": "Lista COMPLETA de TODAS as linhas e valores que vês na Demonstração de Fluxos de Caixa, no formato original português",
  "currentYear": { "capex": number, "dividends": number, "cashBeginning": number },
  "previousYear": { ...mesma estrutura... }
}`

/** Classification of identified pages by financial statement type */
interface PageClassification {
  incomeStatement: number[]
  balanceSheet: number[]
  cashFlow: number[]
  all: number[]
}

/**
 * Progress callback: (type, message, percent)
 * percent is 0-100 representing real pipeline progress.
 */
type ProgressCallback = (type: string, message: string, percent: number) => void

// ── Step weight constants (must sum to ~100 across the full pipeline) ──
// These are set by process.get.ts for the outer steps (read=0, convert=2, save=98, complete=100)
// The extractor owns the range 17→97
const P_IDENTIFY_START = 17
const P_IDENTIFY_END = 27
const P_EXTRACT_START = 27
const P_EXTRACT_END = 77
const P_VALIDATE = 78
const P_CORRECT_1_END = 88
const P_REVALIDATE = 89
const P_CORRECT_2_END = 97

// ── Validation ──

interface ValidationError {
  code: string
  message: string
  severity: 'error' | 'warning'
}

function validateYear(y: YearFinancialData, yearLabel: string): ValidationError[] {
  const errors: ValidationError[] = []

  // Sign checks — costs should be negative or zero
  const shouldBeNegative: { field: keyof YearFinancialData, label: string }[] = [
    { field: 'cogs', label: 'CMVMC' },
    { field: 'sga', label: 'FSE + Gastos com Pessoal' },
    { field: 'depreciation', label: 'Depreciações' },
    { field: 'interestExpense', label: 'Juros Suportados' },
    { field: 'taxes', label: 'Imposto sobre o Rendimento' },
  ]

  for (const { field, label } of shouldBeNegative) {
    const val = y[field]
    if (val !== null && val !== undefined && val > 0) {
      errors.push({
        code: `SIGN_${field.toUpperCase()}`,
        message: `${yearLabel}: "${label}" (${field}) deveria ser negativo mas tem valor ${val}. Custos/gastos devem ser valores NEGATIVOS.`,
        severity: 'error',
      })
    }
  }

  // Revenue should be positive
  if (y.revenue !== null && y.revenue !== undefined && y.revenue < 0) {
    errors.push({
      code: 'SIGN_REVENUE',
      message: `${yearLabel}: "Receita" (revenue) deveria ser positivo mas tem valor ${y.revenue}.`,
      severity: 'error',
    })
  }

  // P&L cascade check
  const plFields = [y.revenue, y.cogs, y.sga, y.otherOperating, y.depreciation, y.interestExpense, y.interestIncome, y.taxes]
  if (plFields.every(v => v !== null && v !== undefined)) {
    const computedNetIncome = plFields.reduce((sum, v) => sum + (v ?? 0), 0)
    const grossProfit = (y.revenue ?? 0) + (y.cogs ?? 0)
    const ebitda = grossProfit + (y.sga ?? 0) + (y.otherOperating ?? 0)
    const ebit = ebitda + (y.depreciation ?? 0)
    const ebt = ebit + (y.interestExpense ?? 0) + (y.interestIncome ?? 0)

    if (y.revenue && Math.abs(y.revenue) > 0) {
      const netMargin = (ebt + (y.taxes ?? 0)) / y.revenue
      if (Math.abs(netMargin) > 1) {
        errors.push({
          code: 'PL_SANITY',
          message: `${yearLabel}: A margem líquida calculada é ${(netMargin * 100).toFixed(1)}%, o que parece irreal. Verifica os valores da DR: revenue=${y.revenue}, cogs=${y.cogs}, sga=${y.sga}, otherOperating=${y.otherOperating}, depreciation=${y.depreciation}, interestExpense=${y.interestExpense}, taxes=${y.taxes}. O resultado líquido calculado é ${computedNetIncome}.`,
          severity: 'error',
        })
      }
    }
  }

  // Balance sheet identity: totalAssets = totalLiabilities + totalEquity
  const totalAssets = safeSum(y.cash, y.accountsReceivable, y.inventories, y.ppe)
  const totalLiabilities = safeSum(y.accountsPayable, y.revolvingCredit, y.longTermDebt)
  const totalEquity = safeSum(y.commonEquity, y.retainedEarnings)

  if (totalAssets !== null && totalLiabilities !== null && totalEquity !== null) {
    const liabPlusEquity = totalLiabilities + totalEquity
    const diff = Math.abs(totalAssets - liabPlusEquity)
    const threshold = Math.abs(totalAssets) * TOLERANCE_RATIO

    if (diff > threshold && diff > 1) {
      errors.push({
        code: 'BALANCE_IDENTITY',
        message: `${yearLabel}: Total do Ativo (${totalAssets}) ≠ Total do Passivo (${totalLiabilities}) + Capital Próprio (${totalEquity}) = ${liabPlusEquity}. Diferença: ${totalAssets - liabPlusEquity}. Verifica os valores do Balanço: cash=${y.cash}, accountsReceivable=${y.accountsReceivable}, inventories=${y.inventories}, ppe=${y.ppe}, accountsPayable=${y.accountsPayable}, revolvingCredit=${y.revolvingCredit}, longTermDebt=${y.longTermDebt}, commonEquity=${y.commonEquity}, retainedEarnings=${y.retainedEarnings}.`,
        severity: 'error',
      })
    }
  }

  // Asset values should be positive (or zero)
  const shouldBePositive: { field: keyof YearFinancialData, label: string }[] = [
    { field: 'cash', label: 'Caixa' },
    { field: 'inventories', label: 'Inventários' },
    { field: 'ppe', label: 'Ativos Fixos' },
  ]

  for (const { field, label } of shouldBePositive) {
    const val = y[field]
    if (val !== null && val !== undefined && val < 0) {
      errors.push({
        code: `SIGN_${field.toUpperCase()}`,
        message: `${yearLabel}: "${label}" (${field}) deveria ser positivo mas tem valor ${val}. Valores do ativo devem ser positivos.`,
        severity: 'warning',
      })
    }
  }

  return errors
}

function safeSum(...vals: (number | null | undefined)[]): number | null {
  const filtered = vals.filter((v): v is number => v !== null && v !== undefined)
  return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) : null
}

/**
 * Cross-check: compare our computed sums against the totals the AI read
 * directly from the PDF. If they don't match, a sub-item was missed or misplaced.
 */
function validateCrossCheck(
  y: YearFinancialData,
  cc: YearCrossCheckTotals,
  yearLabel: string,
): ValidationError[] {
  const errors: ValidationError[] = []

  // Net Income: computed from P&L cascade vs printed in the report
  if (cc.netIncome !== null && cc.netIncome !== undefined) {
    const plFields = [y.revenue, y.cogs, y.sga, y.otherOperating, y.depreciation, y.interestExpense, y.interestIncome, y.taxes]
    if (plFields.every(v => v !== null && v !== undefined)) {
      const computed = plFields.reduce((sum, v) => sum + (v ?? 0), 0)
      const diff = Math.abs(computed - cc.netIncome)
      const strictThreshold = Math.max(Math.abs(cc.netIncome) * TOLERANCE_RATIO, 1)
      const looseThreshold = Math.max(Math.abs(cc.netIncome) * PL_CROSSCHECK_TOLERANCE_RATIO, 1)
      if (diff > looseThreshold) {
        // Large discrepancy — likely a misread value, trigger correction
        errors.push({
          code: 'CROSSCHECK_NET_INCOME',
          message: `${yearLabel}: O Resultado Líquido calculado (${computed.toFixed(2)}) não coincide com o valor impresso no PDF (${cc.netIncome}). Diferença: ${(computed - cc.netIncome).toFixed(2)}. Alguma rubrica da DR pode estar em falta ou com valor incorreto. Verifica revenue=${y.revenue}, cogs=${y.cogs}, sga=${y.sga}, otherOperating=${y.otherOperating}, depreciation=${y.depreciation}, interestExpense=${y.interestExpense}, interestIncome=${y.interestIncome}, taxes=${y.taxes}.`,
          severity: 'error',
        })
      }
      else if (diff > strictThreshold) {
        // Small discrepancy (5-10%) — expected from aggregation, just warn
        errors.push({
          code: 'CROSSCHECK_NET_INCOME',
          message: `${yearLabel}: Pequena diferença entre Resultado Líquido calculado (${computed.toFixed(2)}) e reportado (${cc.netIncome}). Diferença: ${(computed - cc.netIncome).toFixed(2)} (${(diff / Math.abs(cc.netIncome) * 100).toFixed(1)}%). Normal devido à agregação de rubricas.`,
          severity: 'warning',
        })
      }
    }
  }

  // Total Assets: computed vs printed
  if (cc.totalAssets !== null && cc.totalAssets !== undefined) {
    const computed = safeSum(y.cash, y.accountsReceivable, y.inventories, y.ppe)
    if (computed !== null) {
      const diff = Math.abs(computed - cc.totalAssets)
      const threshold = Math.max(Math.abs(cc.totalAssets) * TOLERANCE_RATIO, 1)
      if (diff > threshold) {
        errors.push({
          code: 'CROSSCHECK_TOTAL_ASSETS',
          message: `${yearLabel}: O Total do Ativo calculado (${computed.toFixed(2)}) não coincide com o valor impresso no PDF (${cc.totalAssets}). Diferença: ${(computed - cc.totalAssets).toFixed(2)}. Alguma rubrica do ativo pode estar em falta. Verifica cash=${y.cash}, accountsReceivable=${y.accountsReceivable}, inventories=${y.inventories}, ppe=${y.ppe}.`,
          severity: 'error',
        })
      }
    }
  }

  // Total Liabilities: computed vs printed
  if (cc.totalLiabilities !== null && cc.totalLiabilities !== undefined) {
    const computed = safeSum(y.accountsPayable, y.revolvingCredit, y.longTermDebt)
    if (computed !== null) {
      const diff = Math.abs(computed - cc.totalLiabilities)
      const threshold = Math.max(Math.abs(cc.totalLiabilities) * TOLERANCE_RATIO, 1)
      if (diff > threshold) {
        errors.push({
          code: 'CROSSCHECK_TOTAL_LIABILITIES',
          message: `${yearLabel}: O Total do Passivo calculado (${computed.toFixed(2)}) não coincide com o valor impresso no PDF (${cc.totalLiabilities}). Diferença: ${(computed - cc.totalLiabilities).toFixed(2)}. Alguma rubrica do passivo pode estar em falta. Verifica accountsPayable=${y.accountsPayable}, revolvingCredit=${y.revolvingCredit}, longTermDebt=${y.longTermDebt}.`,
          severity: 'error',
        })
      }
    }
  }

  // Total Equity: computed vs printed
  if (cc.totalEquity !== null && cc.totalEquity !== undefined) {
    const computed = safeSum(y.commonEquity, y.retainedEarnings)
    if (computed !== null) {
      const diff = Math.abs(computed - cc.totalEquity)
      const threshold = Math.max(Math.abs(cc.totalEquity) * TOLERANCE_RATIO, 1)
      if (diff > threshold) {
        errors.push({
          code: 'CROSSCHECK_TOTAL_EQUITY',
          message: `${yearLabel}: O Total do Capital Próprio calculado (${computed.toFixed(2)}) não coincide com o valor impresso no PDF (${cc.totalEquity}). Diferença: ${(computed - cc.totalEquity).toFixed(2)}. Verifica commonEquity=${y.commonEquity}, retainedEarnings=${y.retainedEarnings}.`,
          severity: 'error',
        })
      }
    }
  }

  return errors
}

/**
 * Validate unit plausibility: if revenue is suspiciously small, the unit might be wrong.
 */
function validateUnit(data: FinancialReportData): ValidationError[] {
  const errors: ValidationError[] = []
  const revenue = data.currentYear?.revenue

  if (revenue !== null && revenue !== undefined && revenue > 0) {
    // If unit is "units" but revenue < 10,000 it's likely in thousands
    if (data.unit === 'units' && revenue < 10000) {
      errors.push({
        code: 'UNIT_SUSPICIOUS',
        message: `A unidade está como "units" (euros) mas a receita é apenas ${revenue}€, o que parece demasiado baixo para uma empresa. Verifica se o relatório apresenta valores "em milhares de euros" — nesse caso unit deveria ser "thousands".`,
        severity: 'warning',
      })
    }
    // If unit is "thousands" but revenue > 100,000,000 it's likely in units
    if (data.unit === 'thousands' && revenue > 100000000) {
      errors.push({
        code: 'UNIT_SUSPICIOUS',
        message: `A unidade está como "thousands" (milhares) mas a receita é ${revenue}, o que representaria ${(revenue * 1000 / 1e9).toFixed(1)} mil milhões€. Verifica se os valores já estão em euros — nesse caso unit deveria ser "units".`,
        severity: 'warning',
      })
    }
  }

  return errors
}

function validateExtraction(data: FinancialReportData): ValidationError[] {
  const errors: ValidationError[] = []

  if (!data.companyName) {
    errors.push({ code: 'MISSING_COMPANY', message: 'Nome da empresa não identificado.', severity: 'warning' })
  }
  if (!data.fiscalYear || data.fiscalYear < 2000 || data.fiscalYear > 2030) {
    errors.push({ code: 'INVALID_YEAR', message: `Ano fiscal inválido: ${data.fiscalYear}.`, severity: 'error' })
  }
  if (!data.currentYear?.revenue && data.currentYear?.revenue !== 0) {
    errors.push({ code: 'MISSING_REVENUE', message: 'Receita do ano corrente não extraída.', severity: 'error' })
  }

  // Unit plausibility
  errors.push(...validateUnit(data))

  if (data.currentYear) {
    errors.push(...validateYear(data.currentYear, 'Ano Corrente'))
  }
  if (data.previousYear) {
    errors.push(...validateYear(data.previousYear, 'Ano Anterior'))
  }

  // Cross-check: compare computed sums against PDF-printed totals
  if (data.crossCheck?.currentYear && data.currentYear) {
    errors.push(...validateCrossCheck(data.currentYear, data.crossCheck.currentYear, 'Ano Corrente'))
  }
  if (data.crossCheck?.previousYear && data.previousYear) {
    errors.push(...validateCrossCheck(data.previousYear, data.crossCheck.previousYear, 'Ano Anterior'))
  }

  // Cross-period consistency: cashBeginning should match previous year's cash
  if (data.currentYear?.cashBeginning !== null && data.currentYear?.cashBeginning !== undefined
    && data.previousYear?.cash !== null && data.previousYear?.cash !== undefined) {
    const diff = Math.abs(data.currentYear.cashBeginning - data.previousYear.cash)
    const threshold = Math.max(Math.abs(data.previousYear.cash) * TOLERANCE_RATIO, 1)
    if (diff > threshold) {
      errors.push({
        code: 'CROSSPERIOD_CASH',
        message: `Caixa no início do período corrente (${data.currentYear.cashBeginning}) deveria ser igual à caixa do ano anterior (${data.previousYear.cash}). Diferença: ${(data.currentYear.cashBeginning - data.previousYear.cash).toFixed(2)}.`,
        severity: 'warning',
      })
    }
  }

  return errors
}

// ── OpenAI helpers ──

function handleOpenAIError(err: any, context: string): never {
  const message = err?.message || String(err)

  if (message.includes('max_tokens') || message.includes('context_length')) {
    throw new Error(
      `O pedido excedeu o limite de contexto da API OpenAI (${context}). `
      + 'Verifique o plano da sua chave API — tiers superiores suportam mais tokens. '
      + 'Consulte https://platform.openai.com/account/limits',
    )
  }

  if (message.includes('rate_limit') || message.includes('429') || message.includes('tokens per min') || message.includes('TPM')) {
    throw new Error(
      'A API OpenAI atingiu o limite de pedidos por minuto (TPM). Aguarde um minuto e tente novamente. '
      + 'Se o problema persistir, considere aumentar o tier do plano em https://platform.openai.com/account/limits',
    )
  }

  if (message.includes('401') || message.includes('invalid_api_key') || message.includes('Incorrect API key')) {
    throw new Error(
      'Chave API OpenAI inválida ou expirada. Verifique a configuração NUXT_OPENAI_API_KEY.',
    )
  }

  if (message.includes('insufficient_quota') || message.includes('billing')) {
    throw new Error(
      'Saldo insuficiente na conta OpenAI. Verifique a faturação em https://platform.openai.com/account/billing',
    )
  }

  throw err
}

// ── Phase 1: Page Identification + Classification ──

/**
 * Classify pages by detecting financial statement keywords in parsed text.
 * Returns a classification with matched pages, or null if no matches found.
 * This replaces (or supplements) the GPT-4o-mini vision-based classification
 * when the PDF has a text layer.
 */
function classifyPagesFromText(parsedPages: ParsedPage[]): PageClassification | null {
  const is: number[] = []
  const bs: number[] = []
  const cf: number[] = []

  for (const page of parsedPages) {
    if (!page.hasText)
      continue
    const text = page.text.toLowerCase()
    const idx = page.pageNumber - 1 // convert to 0-based

    // Income Statement
    if (
      text.includes('demonstração de resultados')
      || text.includes('demonstração dos resultados')
      || text.includes('resultados por naturezas')
    ) {
      is.push(idx)
    }
    else if (
      (text.includes('vendas e serviços prestados') || text.includes('vendas e prestação'))
      && (text.includes('resultado líquido') || text.includes('resultado antes de impostos'))
    ) {
      is.push(idx)
    }

    // Balance Sheet
    if (text.includes('balanço')) {
      bs.push(idx)
    }
    else if (
      text.includes('total do ativo')
      && (text.includes('total do passivo') || text.includes('capital próprio'))
    ) {
      bs.push(idx)
    }

    // Cash Flow
    if (text.includes('fluxos de caixa')) {
      cf.push(idx)
    }
    else if (
      text.includes('atividades operacionais')
      && (text.includes('atividades de investimento') || text.includes('investimento'))
    ) {
      cf.push(idx)
    }
  }

  const dedup = (arr: number[]) => [...new Set(arr)].toSorted((a, b) => a - b)
  const all = dedup([...is, ...bs, ...cf])

  if (all.length === 0)
    return null

  console.info(`[report-extractor] Text-based classification — IS: [${is.map(i => i + 1).join(', ')}], BS: [${bs.map(i => i + 1).join(', ')}], CF: [${cf.map(i => i + 1).join(', ')}]`)

  return {
    incomeStatement: dedup(is),
    balanceSheet: dedup(bs),
    cashFlow: dedup(cf),
    all,
  }
}

// Re-export for use in process.get.ts
export { ExtractionLogger } from '~~/server/services/extractionLogger'
export type { ExtractionLogs } from '~~/server/services/extractionLogger'

async function identifyFinancialPages(
  openai: ReturnType<typeof getOpenAIClient>,
  pages: string[],
  onProgress?: ProgressCallback,
): Promise<PageClassification> {
  // Can't classify without images — return empty (caller will use docling/text fallback)
  if (pages.length === 0) {
    return { incomeStatement: [], balanceSheet: [], cashFlow: [], all: [] }
  }
  const totalBatches = Math.ceil(pages.length / IDENTIFICATION_BATCH_SIZE)
  const pRange = P_IDENTIFY_END - P_IDENTIFY_START

  onProgress?.('info', `A identificar e classificar páginas com demonstrações financeiras (${pages.length} páginas, ${totalBatches} ${totalBatches === 1 ? 'lote' : 'lotes'})...`, P_IDENTIFY_START)

  const allClassifications: { incomeStatement: number[], balanceSheet: number[], cashFlow: number[] } = {
    incomeStatement: [],
    balanceSheet: [],
    cashFlow: [],
  }

  for (let batchStart = 0; batchStart < pages.length; batchStart += IDENTIFICATION_BATCH_SIZE) {
    const batchEnd = Math.min(batchStart + IDENTIFICATION_BATCH_SIZE, pages.length)
    const batch = pages.slice(batchStart, batchEnd)
    const batchNum = Math.floor(batchStart / IDENTIFICATION_BATCH_SIZE) + 1
    const batchPercent = P_IDENTIFY_START + Math.round((batchNum / totalBatches) * pRange)

    if (totalBatches > 1) {
      onProgress?.('info', `A identificar páginas (lote ${batchNum}/${totalBatches})...`, batchPercent)
    }

    const imageParts = batch.map(base64 => ({
      type: 'image_url' as const,
      image_url: {
        url: `data:image/png;base64,${base64}`,
        detail: 'low' as const,
      },
    }))

    let response
    try {
      response = await openai.chat.completions.create({
        model: IDENTIFICATION_MODEL,
        messages: [
          {
            role: 'system',
            content: `És um analista que identifica e CLASSIFICA páginas com demonstrações financeiras em relatórios anuais portugueses.

Analisa as imagens e classifica APENAS as páginas que contêm tabelas financeiras numéricas.

CLASSIFICAÇÃO:
- "incomeStatement": Demonstração de Resultados / Demonstração dos Resultados por Naturezas — contém rubricas como Vendas, CMVMC, FSE, Gastos com Pessoal, Depreciações, Resultado Líquido
- "balanceSheet": Balanço — contém rubricas como Ativo, Passivo, Capital Próprio, Caixa e depósitos, Inventários
- "cashFlow": Demonstração de Fluxos de Caixa — contém Atividades Operacionais, Investimento, Financiamento

NÃO incluir: texto narrativo, gráficos, notas às contas (a menos que contenham tabelas resumo), índices, capas.

As páginas estão numeradas sequencialmente a partir de 1.`,
          },
          {
            role: 'user',
            content: [
              ...imageParts,
              {
                type: 'text' as const,
                text: `Estas são as páginas ${batchStart + 1} a ${batchEnd} do relatório. Classifica as páginas que contêm demonstrações financeiras. Devolve JSON: { "incomeStatement": [números], "balanceSheet": [números], "cashFlow": [números] }`,
              },
            ],
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0,
        max_tokens: 500,
      })
    }
    catch (err: any) {
      handleOpenAIError(err, `identificação de ${batch.length} páginas`)
    }

    const content = response.choices[0]?.message?.content || '{}'
    const result = JSON.parse(content)

    for (const type of ['incomeStatement', 'balanceSheet', 'cashFlow'] as const) {
      const pageNums: number[] = result[type] || []
      for (const pageNum of pageNums) {
        const absoluteIndex = pageNum - 1
        if (absoluteIndex >= 0 && absoluteIndex < pages.length) {
          allClassifications[type].push(absoluteIndex)
        }
      }
    }
  }

  // Deduplicate and sort each category
  const dedup = (arr: number[]) => [...new Set(arr)].toSorted((a, b) => a - b)
  const classification: PageClassification = {
    incomeStatement: dedup(allClassifications.incomeStatement),
    balanceSheet: dedup(allClassifications.balanceSheet),
    cashFlow: dedup(allClassifications.cashFlow),
    all: dedup([
      ...allClassifications.incomeStatement,
      ...allClassifications.balanceSheet,
      ...allClassifications.cashFlow,
    ]),
  }

  console.info(`[report-extractor] Page classification — IS: [${classification.incomeStatement.map(i => i + 1).join(', ')}], BS: [${classification.balanceSheet.map(i => i + 1).join(', ')}], CF: [${classification.cashFlow.map(i => i + 1).join(', ')}]`)

  return classification
}

// Shared logger instance for the current extraction — set by extractFinancialData
let _activeLogger: ExtractionLogger | null = null

// ── Phase 2: Per-Statement Data Extraction ──

/**
 * Make a single focused extraction call for a specific financial statement.
 */
async function extractStatement(
  openai: ReturnType<typeof getOpenAIClient>,
  pages: string[],
  pageIndices: number[],
  systemPrompt: string,
  statementLabel: string,
  careful?: boolean,
  pageNumberContext?: string,
  parsedPages?: ParsedPage[],
  doclingPages?: DoclingPage[],
): Promise<Record<string, any>> {
  if (pageIndices.length === 0) {
    console.info(`[report-extractor] No pages for ${statementLabel} — skipping`)
    return {}
  }

  const selectedPages = pageIndices.map(i => pages[i]).filter((p): p is string => typeof p === 'string')

  let prompt = systemPrompt
  if (careful) {
    prompt += CONFIDENCE_PROMPT_SUFFIX
  }

  // Determine if we have useful parsed text for these pages
  const relevantText = parsedPages
    ?.filter(p => pageIndices.includes(p.pageNumber - 1) && p.hasText)
    ?? []
  const hasUsefulText = relevantText.length > 0

  // Check Docling structured tables for these pages
  const hasDoclingTables = doclingPages
    ? doclingPages.some(p => pageIndices.includes(p.pageNumber - 1) && p.tables.length > 0)
    : false

  // When Docling or text is available: use low-detail images (85 tokens each)
  // When no text source: use high-detail images for full OCR
  const hasStructuredData = hasDoclingTables || hasUsefulText
  const imageParts = selectedPages.map(base64 => ({
    type: 'image_url' as const,
    image_url: {
      url: `data:image/png;base64,${base64}`,
      detail: (hasStructuredData ? 'low' : 'high') as 'low' | 'high',
    },
  }))

  // Build text context — prioritize Docling structured tables over raw pdfjs text
  let textContext = ''
  if (hasDoclingTables) {
    const doclingText = formatDoclingTablesForPrompt(doclingPages!, pageIndices)
    textContext = `\n\nTABELAS ESTRUTURADAS (extraídas por OCR com deteção de tabelas — fonte PRIMÁRIA):\n${doclingText}\n\nEstas tabelas foram extraídas automaticamente com deteção ML de linhas/colunas. Os valores numéricos são fiáveis. Mapeia DIRETAMENTE estes valores para os campos JSON pedidos, aplicando a conversão de formato numérico português → número simples.`

    // Add pdfjs text as secondary reference if also available
    if (hasUsefulText) {
      const textSections = relevantText
        .map(p => `--- Página ${p.pageNumber} ---\n${p.text}`)
        .join('\n\n')
      textContext += `\n\nTEXTO EXTRAÍDO DO PDF (referência secundária):\n${textSections}`
    }
  }
  else if (hasUsefulText) {
    const textSections = relevantText
      .map(p => `--- Página ${p.pageNumber} ---\n${p.text}`)
      .join('\n\n')
    textContext = `\n\nTEXTO EXTRAÍDO DO PDF (fonte primária — contém os valores numéricos exatos):\n${textSections}\n\nAs imagens são fornecidas como REFERÊNCIA VISUAL para a estrutura das tabelas. Utiliza os VALORES NUMÉRICOS do texto extraído acima para evitar erros de leitura visual.`
  }

  const pageCtx = pageNumberContext || ''

  let response
  try {
    response = await openai.chat.completions.create({
      model: EXTRACTION_MODEL,
      messages: [
        { role: 'system', content: prompt },
        {
          role: 'user',
          content: [
            ...imageParts,
            {
              type: 'text' as const,
              text: `Extrai os dados da ${statementLabel} destas ${selectedPages.length} páginas de um relatório anual português. Devolve o JSON estruturado conforme especificado.${pageCtx}${textContext}`,
            },
          ],
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0,
      max_tokens: 8192,
    })
  }
  catch (err: any) {
    handleOpenAIError(err, `extração ${statementLabel} de ${selectedPages.length} páginas`)
  }

  const finishReason = response.choices[0]?.finish_reason
  if (finishReason === 'length') {
    console.error(`[report-extractor] ${statementLabel} response truncated (finish_reason: length)`)
    throw new Error(
      `A resposta da IA para ${statementLabel} foi truncada por exceder o limite de tokens. `
      + 'Consulte https://platform.openai.com/account/limits',
    )
  }

  const content = response.choices[0]?.message?.content || '{}'
  const parsed = JSON.parse(content)

  // Coerce numeric-like strings into proper numbers where possible to
  // avoid magnitude/sign issues caused by OCR (spaces/dots as thousands separators)
  try {
    coerceNumericFields(parsed, NUMERIC_FIELDS)
  }
  catch (e) {
    console.warn('[report-extractor] Failed to coerce numeric fields:', e)
  }

  // Log the transcription for debugging then remove it from the result
  if (parsed._transcription) {
    console.info(`[report-extractor] ${statementLabel} transcription:`, parsed._transcription.substring(0, 500))
    _activeLogger?.logTranscription(statementLabel, parsed._transcription)
    delete parsed._transcription
  }

  // Log the raw extraction result
  _activeLogger?.logExtractionResult(statementLabel, parsed)

  return parsed
}

/**
 * Merge per-statement extraction results into a unified FinancialReportData.
 */
function mergeStatementResults(
  plResult: Record<string, any>,
  bsResult: Record<string, any>,
  cfResult: Record<string, any>,
): FinancialReportData {
  const plFields = ['revenue', 'cogs', 'sga', 'otherOperating', 'depreciation', 'interestExpense', 'interestIncome', 'taxes']
  const bsFields = ['cash', 'accountsReceivable', 'inventories', 'ppe', 'accountsPayable', 'revolvingCredit', 'longTermDebt', 'commonEquity', 'retainedEarnings']
  const cfFields = ['capex', 'dividends', 'cashBeginning']

  const buildYear = (yearKey: string): YearFinancialData => {
    const year: any = {}
    for (const f of plFields) year[f] = plResult[yearKey]?.[f] ?? null
    for (const f of bsFields) year[f] = bsResult[yearKey]?.[f] ?? null
    for (const f of cfFields) year[f] = cfResult[yearKey]?.[f] ?? null
    return year as YearFinancialData
  }

  const data: FinancialReportData = {
    companyName: plResult.companyName || bsResult.companyName || '',
    fiscalYear: plResult.fiscalYear || bsResult.fiscalYear || 0,
    currency: plResult.currency || bsResult.currency || 'EUR',
    unit: plResult.unit || bsResult.unit || 'units',
    currentYear: buildYear('currentYear'),
    previousYear: buildYear('previousYear'),
    crossCheck: {
      currentYear: {
        netIncome: plResult.crossCheck?.currentYear?.netIncome ?? null,
        totalAssets: bsResult.crossCheck?.currentYear?.totalAssets ?? null,
        totalLiabilities: bsResult.crossCheck?.currentYear?.totalLiabilities ?? null,
        totalEquity: bsResult.crossCheck?.currentYear?.totalEquity ?? null,
      },
      previousYear: {
        netIncome: plResult.crossCheck?.previousYear?.netIncome ?? null,
        totalAssets: bsResult.crossCheck?.previousYear?.totalAssets ?? null,
        totalLiabilities: bsResult.crossCheck?.previousYear?.totalLiabilities ?? null,
        totalEquity: bsResult.crossCheck?.previousYear?.totalEquity ?? null,
      },
    },
  }

  // Merge confidence if present (careful mode)
  if (plResult.confidence || bsResult.confidence || cfResult.confidence) {
    data.confidence = {
      currentYear: {
        ...plResult.confidence?.currentYear,
        ...bsResult.confidence?.currentYear,
        ...cfResult.confidence?.currentYear,
      },
      previousYear: {
        ...plResult.confidence?.previousYear,
        ...bsResult.confidence?.previousYear,
        ...cfResult.confidence?.previousYear,
      },
    }
  }

  return data
}

async function extractPerStatement(
  openai: ReturnType<typeof getOpenAIClient>,
  pages: string[],
  classification: PageClassification,
  onProgress?: ProgressCallback,
  careful?: boolean,
  parsedPages?: ParsedPage[],
  doclingPages?: DoclingPage[],
): Promise<FinancialReportData> {
  const pStep = Math.round((P_EXTRACT_END - P_EXTRACT_START) / 3)

  // Extract Income Statement
  onProgress?.('info', `A extrair Demonstração de Resultados (${classification.incomeStatement.length} páginas)...`, P_EXTRACT_START)
  const pageCtx = careful
    ? ` As imagens correspondem às páginas ${classification.incomeStatement.map(i => i + 1).join(', ')} do PDF.`
    : ''
  const plResult = await extractStatement(openai, pages, classification.incomeStatement, INCOME_STATEMENT_PROMPT, 'Demonstração de Resultados', careful, pageCtx, parsedPages, doclingPages)

  // Extract Balance Sheet — try deterministic IES parser first (A5101–A5161 codes)
  onProgress?.('info', `A extrair Balanço (${classification.balanceSheet.length} páginas)...`, P_EXTRACT_START + pStep)
  let bsResult: Record<string, any>
  const iesResult = doclingPages ? tryExtractIesBalanceSheet(doclingPages, classification.balanceSheet) : null
  if (iesResult) {
    console.info('[report-extractor] IES balance sheet detected — using deterministic parser (skipping OpenAI)')
    _activeLogger?.log('extraction', 'Balanço result (IES deterministic)', { method: 'ies-parser', ...iesResult })
    bsResult = iesResult
  }
  else {
    const bsPageCtx = careful
      ? ` As imagens correspondem às páginas ${classification.balanceSheet.map(i => i + 1).join(', ')} do PDF.`
      : ''
    bsResult = await extractStatement(openai, pages, classification.balanceSheet, BALANCE_SHEET_PROMPT, 'Balanço', careful, bsPageCtx, parsedPages, doclingPages)
  }

  // Extract Cash Flow
  onProgress?.('info', `A extrair Fluxos de Caixa (${classification.cashFlow.length} páginas)...`, P_EXTRACT_START + (pStep * 2))
  const cfPageCtx = careful
    ? ` As imagens correspondem às páginas ${classification.cashFlow.map(i => i + 1).join(', ')} do PDF.`
    : ''
  const cfResult = await extractStatement(openai, pages, classification.cashFlow, CASH_FLOW_PROMPT, 'Fluxos de Caixa', careful, cfPageCtx, parsedPages, doclingPages)

  // Merge results
  const data = mergeStatementResults(plResult, bsResult, cfResult)

  // Attach full IES detail rows when the deterministic parser was used
  if (iesResult?.detailedBalanceSheet) {
    data.detailedBalanceSheet = iesResult.detailedBalanceSheet
  }

  // Add sourcePages for careful mode
  if (careful) {
    data.sourcePages = {
      incomeStatement: classification.incomeStatement.map(i => i + 1),
      balanceSheet: classification.balanceSheet.map(i => i + 1),
      cashFlow: classification.cashFlow.map(i => i + 1),
    }
  }

  console.info('[report-extractor] Per-statement extraction complete:', {
    companyName: data.companyName,
    fiscalYear: data.fiscalYear,
    unit: data.unit,
    revenueCurrentYear: data.currentYear?.revenue,
    revenuePreviousYear: data.previousYear?.revenue,
  })

  onProgress?.('info', 'Extração concluída.', P_EXTRACT_END)

  return data
}

// ── Phase 3: Self-Correction ──

async function correctExtraction(
  openai: ReturnType<typeof getOpenAIClient>,
  pages: string[],
  classification: PageClassification,
  currentData: FinancialReportData,
  errors: ValidationError[],
  percentEnd: number,
  onProgress?: ProgressCallback,
  careful?: boolean,
  parsedPages?: ParsedPage[],
  doclingPages?: DoclingPage[],
): Promise<FinancialReportData> {
  // Send ALL identified financial pages for correction context
  const availableImages = classification.all
    .map(i => pages[i])
    .filter((p): p is string => typeof p === 'string')

  // Build text context from parsed pages if available
  const relevantText = parsedPages
    ?.filter(p => classification.all.includes(p.pageNumber - 1) && p.hasText)
    ?? []
  let textContext = ''

  // Add Docling structured tables as primary text source
  if (doclingPages) {
    const doclingText = formatDoclingTablesForPrompt(doclingPages, classification.all)
    if (doclingText) {
      textContext += `\n\nTABELAS ESTRUTURADAS (extraídas por OCR com deteção de tabelas — fonte PRIMÁRIA):\n${doclingText}`
    }
  }

  if (relevantText.length > 0) {
    const textSections = relevantText
      .map(p => `--- Página ${p.pageNumber} ---\n${p.text}`)
      .join('\n\n')
    textContext += `\n\nTEXTO EXTRAÍDO DO PDF (referência ${doclingPages ? 'secundária' : 'adicional'} com valores numéricos exatos):\n${textSections}`
  }

  const errorList = errors
    .map((e, i) => `${i + 1}. [${e.severity.toUpperCase()}] ${e.message}`)
    .join('\n')

  // In docling-only mode there are no rendered images. If there is also no textContext
  // (no Docling tables or pdfjs text), correction is impossible — return unchanged data.
  if (availableImages.length === 0 && !textContext.trim()) {
    console.info('[report-extractor] Skipping correction — no rendered images and no text context available')
    onProgress?.('warning', 'Correção ignorada — sem imagens renderizadas disponíveis (modo Docling puro).', percentEnd)
    return currentData
  }

  onProgress?.('correction', `A reenviar para IA com ${errors.length} ${errors.length === 1 ? 'correção' : 'correções'} a aplicar...`, percentEnd - 5)

  const imageParts = availableImages.map(base64 => ({
    type: 'image_url' as const,
    image_url: {
      url: `data:image/png;base64,${base64}`,
      detail: 'high' as const,
    },
  }))

  let response
  try {
    response = await openai.chat.completions.create({
      model: EXTRACTION_MODEL,
      messages: [
        {
          role: 'system',
          content: `És um analista financeiro especializado em relatórios anuais portugueses (SNC).

Foi feita uma extração automática de dados financeiros de um relatório, mas a validação detetou erros. Analisa novamente as páginas originais e corrige APENAS os campos com problemas.

REGRAS DE SINAIS:
- Custos/gastos devem ser NEGATIVOS: cogs, sga, depreciation, interestExpense, taxes
- Rendimentos devem ser POSITIVOS: revenue
- otherOperating pode ser positivo ou negativo (é um saldo líquido de "Outros Rendimentos" - "Outros Gastos" - "Provisões" ± "Imparidades")
- Valores do ativo devem ser POSITIVOS: cash, accountsReceivable, inventories, ppe

IDENTIDADES CONTABILÍSTICAS:
- Total do Ativo = Total do Passivo + Total do Capital Próprio (tolerância 1%)
- Revenue + COGS + SGA + otherOperating + Depreciation + interestExpense + interestIncome + Taxes ≈ Resultado Líquido (tolerância ~10% devido a agregação)

FORMATO DE NÚMEROS PORTUGUESES:
- "." = separador de milhares, "," = separador decimal → converter para números simples
- Parênteses (1.234) = NEGATIVO: -1234

MAPEAMENTO — RÓTULOS PORTUGUESES COMUNS:
- revenue: "Vendas e Serviços Prestados" (+ "Subsídios à Exploração" + "Ganhos/Perdas imputados" + "Variação nos inventários da produção")
- cogs: "CMVMC" / "Custo das Mercadorias Vendidas e das Matérias Consumidas" / "Custo de existências vendidas e consumidas"
- sga: "FSE" / "Fornecimentos e Serviços Externos" + "Gastos com o Pessoal"
- otherOperating: "Outros Rendimentos" - "Outros Gastos" - "Provisões" ± "Imparidades"
- depreciation: "Gastos/Reversões de depreciação e de amortização"
- interestExpense: "Juros e gastos similares suportados"
- interestIncome: "Juros e rendimentos similares obtidos" (se NÃO for linha separada ou estiver incluído em "Outros Rendimentos", usa 0)
- taxes: "Imposto sobre o rendimento do período"
- cash: "Caixa e depósitos Bancários" / "Caixa e depósitos à ordem"
- accountsReceivable: "Créditos a receber" + "Clientes" + "Estado e outros Entes Públicos" (ATIVO) + "Outros Créditos" + "Diferimentos" (ativo)
- inventories: "Inventários"
- ppe: "Ativos Fixos Tangíveis" + "Ativos Intangíveis" + "Participações Financeiras" + "Outros Investimentos Financeiros"
- accountsPayable: "Fornecedores" + "Estado e outros entes públicos" (PASSIVO) + "Outras contas a pagar" + "Diferimentos" (passivo)
- revolvingCredit: "Financiamentos obtidos" (PASSIVO CORRENTE apenas)
- longTermDebt: "Total do passivo não corrente"
- commonEquity: "Capital subscrito" / "Capital social" / "Capital realizado"
- retainedEarnings: TUDO o resto do capital próprio (Reservas + Resultados transitados + Outras rubricas)

NOTA IMPORTANTE sobre "Estado e outros entes públicos": aparece DUAS vezes — uma no Ativo (vai para accountsReceivable) e outra no Passivo (vai para accountsPayable).

Devolve o JSON COMPLETO corrigido (mesma estrutura), não apenas os campos alterados.${careful ? '\n\nMantém os campos "confidence" e "sourcePages" no JSON de resposta, atualizando os níveis de confiança dos campos corrigidos.' : ''}`,
        },
        {
          role: 'user',
          content: [
            ...imageParts,
            {
              type: 'text' as const,
              text: `${availableImages.length === 0 ? 'Não existem imagens das páginas (modo Docling puro — extração apenas por texto estruturado).\n\n' : ''}A extração anterior devolveu estes dados:

${JSON.stringify(currentData, null, 2)}

A validação detetou os seguintes problemas:

${errorList}

Por favor, analisa as fontes de texto disponíveis e corrige os campos com problemas. Devolve o JSON COMPLETO corrigido.${textContext}`,
            },
          ],
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0,
      max_tokens: 8192,
    })
  }
  catch (err: any) {
    handleOpenAIError(err, 'correção de extração')
  }

  const content = response.choices[0]?.message?.content || '{}'
  const corrected = JSON.parse(content)
  try {
    coerceNumericFields(corrected, NUMERIC_FIELDS)
  }
  catch (e) {
    console.warn('[report-extractor] Failed to coerce numeric fields on correction:', e)
  }

  console.info('[report-extractor] Corrected extraction:', {
    companyName: corrected.companyName,
    fiscalYear: corrected.fiscalYear,
    revenueCurrentYear: corrected.currentYear?.revenue,
    revenuePreviousYear: corrected.previousYear?.revenue,
  })

  onProgress?.('info', 'Correção recebida.', percentEnd)

  return corrected as FinancialReportData
}

// ── Main entry point ──

/**
 * Extract financial data from rendered PDF page images using OpenAI.
 *
 * Hybrid approach with 3 data source tiers:
 * 1. Docling structured tables (ML-based table extraction + OCR) — best accuracy
 * 2. pdfjs-dist parsed text (text layer extraction) — good for text-layer PDFs
 * 3. GPT-4o vision (high-detail images) — fallback for scanned PDFs without Docling
 *
 * Pipeline:
 * Phase 1: Classify pages via keyword matching (text/Docling) or gpt-4o-mini vision
 * Phase 2: Per-statement extraction: 3 focused gpt-4o calls, one per statement type
 *   - When Docling/text available: structured data as primary source + images at detail:low
 *   - When no text source: images at detail:high (full OCR)
 * Phase 3: Validate + self-correct: if errors found, send back to gpt-4o with all sources
 */
export async function extractFinancialData(
  pages: string[],
  onProgress?: ProgressCallback,
  careful?: boolean,
  parsedPages?: ParsedPage[],
  doclingResult?: DoclingResult,
): Promise<{ data: FinancialReportData, logger: ExtractionLogger }> {
  const openai = getOpenAIClient()
  const logger = new ExtractionLogger()
  _activeLogger = logger

  // Log raw parsing input for debugging (visible in LogsDialog)
  if (parsedPages) {
    for (const page of parsedPages) {
      logger.logParsedText(page.pageNumber, page.text, page.hasText)
    }
  }
  if (doclingResult) {
    for (const page of doclingResult.pages) {
      logger.logDoclingPage(page.pageNumber, page.tables, page.text)
    }
  }

  const doclingPages = doclingResult?.pages
  const doclingTableCount = doclingPages?.reduce((sum, p) => sum + p.tables.length, 0) ?? 0

  logger.log('pipeline', 'Extraction started', {
    totalPages: pages.length,
    parsedTextPages: parsedPages?.filter(p => p.hasText).length ?? 0,
    doclingPages: doclingPages?.length ?? 0,
    doclingTables: doclingTableCount,
    mode: careful ? 'careful' : 'direct',
  })

  let classification: PageClassification

  // For small PDFs (≤ 5 pages) with rendered images, skip identification — use all pages for all statements
  if (pages.length > 0 && pages.length <= 5) {
    const allIndices = pages.map((_, i) => i)
    classification = {
      incomeStatement: allIndices,
      balanceSheet: allIndices,
      cashFlow: allIndices,
      all: allIndices,
    }
    logger.logClassification('small-pdf-skip', classification)
    onProgress?.('info', 'A extrair dados financeiros...', P_EXTRACT_START)
  }
  else {
    // Try text-based classification first (no LLM call needed)
    const textHasContent = parsedPages?.some(p => p.hasText) ?? false
    let textClassification: PageClassification | null = null

    if (textHasContent) {
      textClassification = classifyPagesFromText(parsedPages!)
    }

    // If pdfjs text classification failed, try Docling text
    if ((!textClassification || textClassification.all.length === 0) && doclingPages && doclingPages.length > 0) {
      const doclingAsParsedPages: ParsedPage[] = doclingPages.map(p => ({
        pageNumber: p.pageNumber,
        // Combine page text WITH table header content so pages whose text layer
        // only contains a footer (e.g. IES "Comprovativo" line) are still
        // classified correctly from their table headers (e.g. "BALANÇO").
        text: [
          p.text,
          ...p.tables.map(t => `${t.headers.join(' ')} ${t.rows.slice(0, 5).map(r => r.join(' ')).join(' ')}`),
        ].filter(Boolean).join(' '),
        hasText: !!(p.text || p.tables.length > 0),
      }))
      textClassification = classifyPagesFromText(doclingAsParsedPages)
      if (textClassification) {
        console.info('[report-extractor] Classification via Docling text succeeded where pdfjs text failed')
      }
    }

    if (textClassification && textClassification.all.length > 0) {
      classification = textClassification
      logger.logClassification('text', classification)
      onProgress?.('info', `Páginas classificadas por análise de texto (${classification.all.length} páginas identificadas).`, P_IDENTIFY_END)
    }
    else {
      // Fall back to vision-based classification (gpt-4o-mini)
      logger.startTimer('vision-classification')
      classification = await identifyFinancialPages(openai, pages, onProgress)
      logger.endTimer('vision-classification', 'classification', 'Vision-based classification complete')
      logger.logClassification('vision', classification)
    }

    if (classification.all.length === 0) {
      onProgress?.('warning', 'Não foram identificadas demonstrações financeiras. A tentar com as primeiras páginas...', P_IDENTIFY_END)
      // Prefer docling page indices (0-based) over rendered page indices
      const fallback = doclingPages && doclingPages.length > 0
        ? doclingPages.map(p => p.pageNumber - 1)
        : pages.slice(0, 10).map((_, i) => i)
      classification = {
        incomeStatement: fallback,
        balanceSheet: fallback,
        cashFlow: fallback,
        all: fallback,
      }
    }

    // If any statement type has no pages, fall back to all identified pages
    if (classification.incomeStatement.length === 0) {
      classification.incomeStatement = classification.all
    }
    if (classification.balanceSheet.length === 0) {
      classification.balanceSheet = classification.all
    }
    if (classification.cashFlow.length === 0) {
      classification.cashFlow = classification.all
    }
  }

  // Phase 2: Per-statement extraction (gpt-4o, 3 focused calls)
  logger.startTimer('extraction')
  let data = await extractPerStatement(openai, pages, classification, onProgress, careful, parsedPages, doclingPages)
  logger.endTimer('extraction', 'extraction', 'Per-statement extraction complete')

  // Phase 3: Validate + self-correct loop
  let correctionAttemptCount = 0
  let lastErrors: ValidationError[] = []
  for (let attempt = 0; attempt < MAX_CORRECTION_ATTEMPTS; attempt++) {
    const pValidate = attempt === 0 ? P_VALIDATE : P_REVALIDATE
    onProgress?.('validation', 'A validar dados extraídos...', pValidate)

    const errors = validateExtraction(data)
    const criticalErrors = errors.filter(e => e.severity === 'error')
    const warnings = errors.filter(e => e.severity === 'warning')
    lastErrors = errors

    logger.logValidation(attempt + 1, errors)

    // Log each validation finding individually
    for (const err of criticalErrors) {
      onProgress?.('validation', `Erro: ${err.message}`, pValidate)
    }
    for (const warn of warnings) {
      onProgress?.('warning', `Aviso: ${warn.message}`, pValidate)
    }

    if (criticalErrors.length === 0) {
      if (warnings.length > 0) {
        console.info(`[report-extractor] Validation passed with ${warnings.length} warning(s):`, warnings.map(w => w.message))
      }
      else {
        console.info('[report-extractor] Validation passed — no issues found')
      }
      onProgress?.('success', 'Validação concluída — dados corretos.', P_CORRECT_2_END)
      break
    }

    console.info(`[report-extractor] Validation found ${criticalErrors.length} error(s) (attempt ${attempt + 1}/${MAX_CORRECTION_ATTEMPTS}):`, criticalErrors.map(e => e.message))

    if (attempt < MAX_CORRECTION_ATTEMPTS - 1) {
      correctionAttemptCount++
      const percentEnd = attempt === 0 ? P_CORRECT_1_END : P_CORRECT_2_END
      onProgress?.('correction', `Detetados ${criticalErrors.length} ${criticalErrors.length === 1 ? 'problema' : 'problemas'}. A reenviar para IA com instruções de correção...`, pValidate + 1)
      logger.logCorrection(correctionAttemptCount, criticalErrors.length)
      logger.startTimer(`correction-${correctionAttemptCount}`)
      data = await correctExtraction(openai, pages, classification, data, criticalErrors, percentEnd, onProgress, careful, parsedPages, doclingPages)
      logger.endTimer(`correction-${correctionAttemptCount}`, 'correction', `Correction attempt ${correctionAttemptCount} complete`)
      onProgress?.('info', 'A re-validar...', P_REVALIDATE)
    }
    else {
      console.info(`[report-extractor] Max correction attempts reached. Remaining errors:`, criticalErrors.map(e => e.message))
      onProgress?.('warning', `Validação concluída com ${criticalErrors.length} ${criticalErrors.length === 1 ? 'problema pendente' : 'problemas pendentes'} — recomenda-se verificação manual.`, P_CORRECT_2_END)
    }
  }

  // Finalize logger
  const finalErrors = lastErrors.filter(e => e.severity === 'error')
  const finalWarnings = lastErrors.filter(e => e.severity === 'warning')
  logger.finalize({
    totalPages: pages.length,
    parsedTextPages: parsedPages?.filter(p => p.hasText).length ?? 0,
    doclingPages: doclingPages?.length ?? 0,
    doclingTables: doclingTableCount,
    classificationMethod: pages.length <= 5
      ? 'small-pdf-skip'
      : (parsedPages?.some(p => p.hasText) ? 'text' : 'vision'),
    classifiedPages: {
      incomeStatement: classification.incomeStatement.map(i => i + 1),
      balanceSheet: classification.balanceSheet.map(i => i + 1),
      cashFlow: classification.cashFlow.map(i => i + 1),
    },
    correctionAttempts: correctionAttemptCount,
    finalValidationErrors: finalErrors.length,
    finalValidationWarnings: finalWarnings.length,
  })

  _activeLogger = null

  return { data, logger }
}
