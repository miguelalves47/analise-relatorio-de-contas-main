/**
 * Financial data extracted from Portuguese annual reports (Relatório e Contas).
 *
 * Maps to the 3-statement Excel template (Income Statement, Balance Sheet, Cash Flow).
 * All monetary values should be plain numbers (no formatting).
 */

export interface YearFinancialData {
  // Income Statement
  revenue: number | null
  cogs: number | null
  sga: number | null
  otherOperating: number | null
  depreciation: number | null
  interestExpense: number | null
  interestIncome: number | null
  taxes: number | null

  // Balance Sheet — Assets
  cash: number | null
  accountsReceivable: number | null
  inventories: number | null
  ppe: number | null

  // Balance Sheet — Liabilities
  accountsPayable: number | null
  revolvingCredit: number | null
  longTermDebt: number | null

  // Balance Sheet — Equity
  commonEquity: number | null
  retainedEarnings: number | null

  // Cash Flow
  capex: number | null
  dividends: number | null
  cashBeginning: number | null
}

/**
 * Cross-check totals read directly from the PDF.
 * These are the values printed in the report itself (not computed by us).
 * Used to verify that our disaggregated extraction is correct.
 */
export interface YearCrossCheckTotals {
  /** "Resultado Líquido do Período" as printed in the Demonstração de Resultados */
  netIncome: number | null
  /** "Total do Ativo" as printed in the Balanço */
  totalAssets: number | null
  /** "Total do Passivo" as printed in the Balanço */
  totalLiabilities: number | null
  /** "Total do Capital Próprio" as printed in the Balanço */
  totalEquity: number | null
}

/** Confidence level per field (careful mode only) */
export type ConfidenceLevel = 'high' | 'medium' | 'low'

/** Per-field confidence + source page (careful mode only) */
export interface FieldConfidence {
  level: ConfidenceLevel
  sourcePage?: number
}

/** Confidence metadata for all year fields */
export type YearConfidence = Partial<Record<keyof YearFinancialData, FieldConfidence>>

/** Source page mapping for each financial statement section */
export interface SourcePages {
  incomeStatement: number[]
  balanceSheet: number[]
  cashFlow: number[]
}

/** Single row in the detailed IES balance sheet view */
export interface IesDetailRow {
  /** IES code (A5101…A5161) or null for section headers */
  code: string | null
  label: string
  currentYear: number | null
  previousYear: number | null
  /** Row display type: section header, regular item, subtotal (SOMA), or grand total */
  type: 'section' | 'item' | 'subtotal' | 'total'
}

export interface FinancialReportData {
  companyName: string
  fiscalYear: number
  currency: string
  unit: string // e.g., "thousands", "millions", "units"

  currentYear: YearFinancialData
  previousYear: YearFinancialData

  /** Cross-check totals read directly from the PDF for verification */
  crossCheck?: {
    currentYear: YearCrossCheckTotals
    previousYear: YearCrossCheckTotals
  }

  /** Confidence metadata (careful mode only) */
  confidence?: {
    currentYear: YearConfidence
    previousYear: YearConfidence
  }

  /** Which PDF pages contain each section (careful mode only) */
  sourcePages?: SourcePages

  /**
   * Full line-by-line IES balance sheet extracted by the deterministic parser.
   * Only present when an IES (04-A form) was detected and successfully parsed.
   */
  detailedBalanceSheet?: IesDetailRow[]
}
