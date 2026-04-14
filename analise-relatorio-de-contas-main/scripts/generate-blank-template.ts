import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
/**
 * Generates a clean blank XLSX template from scratch using ExcelJS.
 *
 * Two sheets:
 *   1. "Demonstrações Financeiras" — Income Statement, Cash Flow, Balance Sheet, Other Info
 *   2. "Cálculo de Rácios" — Profitability, Asset Utilization, Leverage, Liquidity, Growth, DuPont
 *
 * Only 2 year columns: Ano Anterior (col C) and Ano Corrente (col D).
 * All labels in pt-PT, no branding, no images.
 */
import ExcelJS from 'exceljs'

const __dirname = dirname(fileURLToPath(import.meta.url))

// ── Shared style constants ──

// Dark navy for section banners and column headers
const DARK_FILL: ExcelJS.FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1B2A4A' },
}
// Subtle warm gray tint for total rows
const TOTAL_FILL: ExcelJS.FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF3F4F6' },
}
// Light steel tint for subsection headers
const SUBSECTION_FILL: ExcelJS.FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE8EBF0' },
}

const WHITE_FONT: Partial<ExcelJS.Font> = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
const SECTION_FONT: Partial<ExcelJS.Font> = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }
const SUBSECTION_FONT: Partial<ExcelJS.Font> = { bold: true, color: { argb: 'FF1B2A4A' }, size: 11 }
const LABEL_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FF374151' }, size: 11 }
const TOTAL_FONT: Partial<ExcelJS.Font> = { bold: true, color: { argb: 'FF111827' }, size: 11 }
const NUM_FMT = '#,##0;(#,##0);"-"'
const PCT_FMT = '0.00%;(0.00%);"-"'
const RATIO_FMT = '0.00"x";(0.00"x");"-"'
const DAYS_FMT = '0.0" dias";(0.0" dias");"-"'
const THIN_BORDER_BOTTOM: Partial<ExcelJS.Borders> = {
  bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
}
const THICK_BORDER_BOTTOM: Partial<ExcelJS.Borders> = {
  bottom: { style: 'medium', color: { argb: 'FF1B2A4A' } },
}
const THICK_BORDER_TOP: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FF1B2A4A' } },
}
const DOUBLE_BORDER_BOTTOM: Partial<ExcelJS.Borders> = {
  bottom: { style: 'double', color: { argb: 'FF1B2A4A' } },
}

// Sheet name constant used in cross-sheet formula references
const FS_SHEET = 'Demonstrações Financeiras'
const FS_SHEET_REF = `'${FS_SHEET}'`

// ── Helper to set a row ──

interface RowDef {
  label?: string
  formula_c?: string
  formula_d?: string
  style?: 'section' | 'subsection' | 'label' | 'total' | 'header' | 'subtitle' | 'check'
  numFmt?: string
  border?: 'thin' | 'thick' | 'double' | 'thick-top'
  indent?: number
  // For ratio sheet: description column (D) and equal sign columns
  desc?: string
  formula_e?: string // = sign column
  ratio_c?: string
  ratio_d?: string
  ratioFmt?: string
}

function applyRow(sheet: ExcelJS.Worksheet, rowNum: number, def: RowDef, cols = { labelCol: 2, dataCol1: 3, dataCol2: 4 }) {
  const row = sheet.getRow(rowNum)
  const maxCol = 6

  // Section header: dark navy banner across all columns
  if (def.style === 'section') {
    for (let c = 1; c <= maxCol; c++) {
      row.getCell(c).fill = DARK_FILL
      row.getCell(c).font = SECTION_FONT
    }
    if (def.label) {
      row.getCell(cols.labelCol).value = def.label
    }
    row.height = 28
    return
  }

  // Column header row: dark fill with white text
  if (def.style === 'header') {
    for (let c = 1; c <= maxCol; c++) {
      row.getCell(c).fill = DARK_FILL
      row.getCell(c).font = WHITE_FONT
    }
    return
  }

  // Subsection header: light steel background
  if (def.style === 'subsection') {
    for (let c = 1; c <= maxCol; c++) {
      row.getCell(c).fill = SUBSECTION_FILL
    }
    if (def.label) {
      const cell = row.getCell(cols.labelCol)
      cell.value = def.label
      cell.font = SUBSECTION_FONT
    }
    return
  }

  // Label
  if (def.label) {
    const cell = row.getCell(cols.labelCol)
    cell.value = def.label
    const font = def.style === 'total'
      ? TOTAL_FONT
      : def.style === 'check'
        ? { size: 11, italic: true, color: { argb: 'FF9CA3AF' } } as Partial<ExcelJS.Font>
        : LABEL_FONT
    cell.font = font
    if (def.indent) {
      cell.alignment = { indent: def.indent }
    }
  }

  // Total rows get a subtle background tint
  if (def.style === 'total') {
    for (let c = 1; c <= maxCol; c++) {
      row.getCell(c).fill = TOTAL_FILL
    }
  }

  const fmt = def.numFmt || NUM_FMT

  if (def.formula_c) {
    const cell = row.getCell(cols.dataCol1)
    cell.value = { formula: def.formula_c } as ExcelJS.CellFormulaValue
    cell.numFmt = fmt
    if (def.style === 'total')
      cell.font = TOTAL_FONT
  }

  if (def.formula_d) {
    const cell = row.getCell(cols.dataCol2)
    cell.value = { formula: def.formula_d } as ExcelJS.CellFormulaValue
    cell.numFmt = fmt
    if (def.style === 'total')
      cell.font = TOTAL_FONT
  }

  // Apply border
  if (def.border) {
    const borderStyle = def.border === 'thin'
      ? THIN_BORDER_BOTTOM
      : def.border === 'thick'
        ? THICK_BORDER_BOTTOM
        : def.border === 'thick-top'
          ? THICK_BORDER_TOP
          : DOUBLE_BORDER_BOTTOM
    for (let c = 1; c <= maxCol; c++) {
      row.getCell(c).border = borderStyle
    }
  }
}

// ── Build the Financial Statements sheet ──

function buildFinancialStatements(wb: ExcelJS.Workbook) {
  const ws = wb.addWorksheet(FS_SHEET)

  // Column widths
  ws.getColumn(1).width = 3 // spacer
  ws.getColumn(2).width = 38 // labels
  ws.getColumn(3).width = 20 // Ano Anterior
  ws.getColumn(4).width = 20 // Ano Corrente

  const C = { labelCol: 2, dataCol1: 3, dataCol2: 4 }

  let r = 1

  // ── INCOME STATEMENT ──
  applyRow(ws, r++, { label: 'Demonstração de Resultados', style: 'section' })
  r++ // blank
  applyRow(ws, r, { style: 'header' })
  ws.getCell(`B${r}`).value = 'Valores em euros'
  ws.getCell(`C${r}`).value = 'Ano Anterior'
  ws.getCell(`D${r}`).value = 'Ano Corrente'
  ws.getCell(`B${r}`).font = WHITE_FONT
  ws.getCell(`C${r}`).font = WHITE_FONT
  ws.getCell(`C${r}`).alignment = { horizontal: 'right' }
  ws.getCell(`D${r}`).font = WHITE_FONT
  ws.getCell(`D${r}`).alignment = { horizontal: 'right' }
  r++
  r++ // blank

  // Data input rows (these get filled by excelFiller)
  const ROW_REVENUE = r
  applyRow(ws, r++, { label: 'Receita', indent: 1 }) // row 6
  const ROW_COGS = r
  applyRow(ws, r++, { label: 'CMVMC', indent: 1 })
  const ROW_GROSS = r
  applyRow(ws, r++, {
    label: 'Resultado Bruto',
    style: 'total',
    formula_c: `SUM(C${ROW_REVENUE}:C${ROW_COGS})`,
    formula_d: `SUM(D${ROW_REVENUE}:D${ROW_COGS})`,
    border: 'thin',
  })
  r++ // blank
  const ROW_SGA = r
  applyRow(ws, r++, { label: 'FSE + Gastos com Pessoal', indent: 1 })
  const ROW_OTHER = r
  applyRow(ws, r++, { label: 'Outros Rendimentos e Gastos', indent: 1 })
  const ROW_EBITDA = r
  applyRow(ws, r++, {
    label: 'EBITDA',
    style: 'total',
    formula_c: `C${ROW_GROSS}+C${ROW_SGA}+C${ROW_OTHER}`,
    formula_d: `D${ROW_GROSS}+D${ROW_SGA}+D${ROW_OTHER}`,
    border: 'thin',
  })
  r++ // blank
  const ROW_DEPRECIATION = r
  applyRow(ws, r++, { label: 'Depreciações e Amortizações', indent: 1 })
  const ROW_EBIT = r
  applyRow(ws, r++, {
    label: 'EBIT',
    style: 'total',
    formula_c: `C${ROW_EBITDA}+C${ROW_DEPRECIATION}`,
    formula_d: `D${ROW_EBITDA}+D${ROW_DEPRECIATION}`,
    border: 'thin',
  })
  r++ // blank
  const ROW_INTEREST_EXP = r
  applyRow(ws, r++, { label: 'Juros Suportados', indent: 1 })
  const ROW_INTEREST_INC = r
  applyRow(ws, r++, { label: 'Juros Obtidos', indent: 1 })
  const ROW_EBT = r
  applyRow(ws, r++, {
    label: 'RAI',
    style: 'total',
    formula_c: `C${ROW_EBIT}+C${ROW_INTEREST_EXP}+C${ROW_INTEREST_INC}`,
    formula_d: `D${ROW_EBIT}+D${ROW_INTEREST_EXP}+D${ROW_INTEREST_INC}`,
    border: 'thin',
  })
  r++ // blank
  const ROW_TAXES = r
  applyRow(ws, r++, { label: 'Imposto sobre o Rendimento', indent: 1 })
  r++ // blank
  const ROW_NET_INCOME = r
  applyRow(ws, r++, {
    label: 'Resultado Líquido',
    style: 'total',
    formula_c: `C${ROW_EBT}+C${ROW_TAXES}`,
    formula_d: `D${ROW_EBT}+D${ROW_TAXES}`,
    border: 'double',
  })

  r += 2

  // ── CASH FLOW STATEMENT ──
  const cfStart = r
  applyRow(ws, r++, { label: 'Demonstração de Fluxos de Caixa', style: 'section' })
  r++
  applyRow(ws, r, { style: 'header' })
  ws.getCell(`B${r}`).value = 'Valores em euros'
  ws.getCell(`C${r}`).value = 'Ano Anterior'
  ws.getCell(`D${r}`).value = 'Ano Corrente'
  ws.getCell(`B${r}`).font = WHITE_FONT
  ws.getCell(`C${r}`).font = WHITE_FONT
  ws.getCell(`C${r}`).alignment = { horizontal: 'right' }
  ws.getCell(`D${r}`).font = WHITE_FONT
  ws.getCell(`D${r}`).alignment = { horizontal: 'right' }
  r++
  r++

  applyRow(ws, r++, { label: 'FLUXOS DAS ATIVIDADES OPERACIONAIS', style: 'subsection' })
  const ROW_CF_NI = r
  applyRow(ws, r++, {
    label: 'Resultado Líquido',
    indent: 1,
    formula_c: `C${ROW_NET_INCOME}`,
    formula_d: `D${ROW_NET_INCOME}`,
  })
  const ROW_CF_DEP = r
  applyRow(ws, r++, {
    label: 'Depreciações',
    indent: 1,
    formula_c: `-C${ROW_DEPRECIATION}`,
    formula_d: `-D${ROW_DEPRECIATION}`,
  })
  const ROW_CF_AR = r
  applyRow(ws, r++, {
    label: 'Variação de Clientes',
    indent: 1,
  })
  const ROW_CF_INV = r
  applyRow(ws, r++, {
    label: 'Variação de Inventários',
    indent: 1,
  })
  const ROW_CF_AP = r
  applyRow(ws, r++, {
    label: 'Variação de Fornecedores',
    indent: 1,
  })
  const ROW_CF_OP_SUB = r
  applyRow(ws, r++, {
    label: 'Subtotal',
    style: 'total',
    formula_c: `SUM(C${ROW_CF_NI}:C${ROW_CF_AP})`,
    formula_d: `SUM(D${ROW_CF_NI}:D${ROW_CF_AP})`,
    border: 'thin',
  })
  r++

  applyRow(ws, r++, { label: 'FLUXOS DAS ATIVIDADES DE INVESTIMENTO', style: 'subsection' })
  const ROW_CAPEX = r
  applyRow(ws, r++, { label: 'Investimento em Ativos Fixos', indent: 1 })
  const ROW_CF_INV_SUB = r
  applyRow(ws, r++, {
    label: 'Subtotal',
    style: 'total',
    formula_c: `SUM(C${ROW_CAPEX})`,
    formula_d: `SUM(D${ROW_CAPEX})`,
    border: 'thin',
  })
  r++

  applyRow(ws, r++, { label: 'FLUXOS DAS ATIVIDADES DE FINANCIAMENTO', style: 'subsection' })
  const ROW_CF_LTD = r
  applyRow(ws, r++, {
    label: 'Variação de Empréstimos a Longo Prazo',
    indent: 1,
  })
  const ROW_CF_EQ = r
  applyRow(ws, r++, {
    label: 'Variação de Capital Próprio',
    indent: 1,
  })
  const ROW_DIVIDENDS = r
  applyRow(ws, r++, { label: 'Dividendos', indent: 1 })
  const ROW_CF_REV = r
  applyRow(ws, r++, {
    label: 'Variação de Empréstimos a Curto Prazo',
    indent: 1,
  })
  const ROW_CF_FIN_SUB = r
  applyRow(ws, r++, {
    label: 'Subtotal',
    style: 'total',
    formula_c: `SUM(C${ROW_CF_LTD}:C${ROW_CF_REV})`,
    formula_d: `SUM(D${ROW_CF_LTD}:D${ROW_CF_REV})`,
    border: 'thin',
  })
  r++

  applyRow(ws, r++, { label: 'SALDO DE CAIXA', style: 'subsection' })
  const ROW_CASH_BEG = r
  applyRow(ws, r++, { label: 'Início do Período', indent: 1 })
  const ROW_CASH_CHANGE = r
  applyRow(ws, r++, {
    label: 'Aumento / (Diminuição)',
    indent: 1,
    formula_c: `C${ROW_CF_OP_SUB}+C${ROW_CF_INV_SUB}+C${ROW_CF_FIN_SUB}`,
    formula_d: `D${ROW_CF_OP_SUB}+D${ROW_CF_INV_SUB}+D${ROW_CF_FIN_SUB}`,
  })
  const ROW_CASH_END = r
  applyRow(ws, r++, {
    label: 'Fim do Período',
    style: 'total',
    formula_c: `C${ROW_CASH_BEG}+C${ROW_CASH_CHANGE}`,
    formula_d: `D${ROW_CASH_BEG}+D${ROW_CASH_CHANGE}`,
    border: 'double',
  })

  r += 2

  // ── BALANCE SHEET ──
  applyRow(ws, r++, { label: 'Balanço', style: 'section' })
  r++
  applyRow(ws, r, { style: 'header' })
  ws.getCell(`B${r}`).value = 'Valores em euros'
  ws.getCell(`C${r}`).value = 'Ano Anterior'
  ws.getCell(`D${r}`).value = 'Ano Corrente'
  ws.getCell(`B${r}`).font = WHITE_FONT
  ws.getCell(`C${r}`).font = WHITE_FONT
  ws.getCell(`C${r}`).alignment = { horizontal: 'right' }
  ws.getCell(`D${r}`).font = WHITE_FONT
  ws.getCell(`D${r}`).alignment = { horizontal: 'right' }
  r++
  r++

  applyRow(ws, r++, { label: 'ATIVO', style: 'subsection' })
  r++
  const ROW_CASH = r
  applyRow(ws, r++, { label: 'Caixa e Depósitos Bancários', indent: 1 })
  const ROW_AR = r
  applyRow(ws, r++, { label: 'Clientes e Outros Créditos', indent: 1 })
  const ROW_INVENTORIES = r
  applyRow(ws, r++, { label: 'Inventários', indent: 1 })
  const ROW_CURRENT_ASSETS = r
  applyRow(ws, r++, {
    label: 'Total do Ativo Corrente',
    style: 'total',
    formula_c: `SUM(C${ROW_CASH}:C${ROW_INVENTORIES})`,
    formula_d: `SUM(D${ROW_CASH}:D${ROW_INVENTORIES})`,
    border: 'thin',
  })
  r++
  const ROW_PPE = r
  applyRow(ws, r++, { label: 'Ativos Fixos Tangíveis e Intangíveis', indent: 1 })
  r++
  const ROW_TOTAL_ASSETS = r
  applyRow(ws, r++, {
    label: 'Total do Ativo',
    style: 'total',
    formula_c: `C${ROW_CURRENT_ASSETS}+C${ROW_PPE}`,
    formula_d: `D${ROW_CURRENT_ASSETS}+D${ROW_PPE}`,
    border: 'thick',
  })

  r += 2
  applyRow(ws, r++, { label: 'PASSIVO', style: 'subsection' })
  r++
  const ROW_AP = r
  applyRow(ws, r++, { label: 'Fornecedores e Outras Dívidas', indent: 1 })
  const ROW_REVOLVING = r
  applyRow(ws, r++, { label: 'Empréstimos a Curto Prazo', indent: 1 })
  const ROW_CURRENT_LIAB = r
  applyRow(ws, r++, {
    label: 'Total do Passivo Corrente',
    style: 'total',
    formula_c: `SUM(C${ROW_AP}:C${ROW_REVOLVING})`,
    formula_d: `SUM(D${ROW_AP}:D${ROW_REVOLVING})`,
    border: 'thin',
  })
  r++
  const ROW_LTD = r
  applyRow(ws, r++, { label: 'Passivo Não Corrente', indent: 1 })
  const ROW_TOTAL_LIAB = r
  applyRow(ws, r++, {
    label: 'Total do Passivo',
    style: 'total',
    formula_c: `C${ROW_CURRENT_LIAB}+C${ROW_LTD}`,
    formula_d: `D${ROW_CURRENT_LIAB}+D${ROW_LTD}`,
    border: 'thick',
  })

  r += 2
  applyRow(ws, r++, { label: 'CAPITAL PRÓPRIO', style: 'subsection' })
  r++
  const ROW_COMMON_EQ = r
  applyRow(ws, r++, { label: 'Capital Social', indent: 1 })
  const ROW_RETAINED = r
  applyRow(ws, r++, { label: 'Resultados Transitados e Outras Reservas', indent: 1 })
  const ROW_TOTAL_EQUITY = r
  applyRow(ws, r++, {
    label: 'Total do Capital Próprio',
    style: 'total',
    formula_c: `SUM(C${ROW_COMMON_EQ}:C${ROW_RETAINED})`,
    formula_d: `SUM(D${ROW_COMMON_EQ}:D${ROW_RETAINED})`,
    border: 'thin',
  })

  r++
  const ROW_TOTAL_LE = r
  applyRow(ws, r++, {
    label: 'Total do Passivo e Capital Próprio',
    style: 'total',
    formula_c: `C${ROW_TOTAL_LIAB}+C${ROW_TOTAL_EQUITY}`,
    formula_d: `D${ROW_TOTAL_LIAB}+D${ROW_TOTAL_EQUITY}`,
    border: 'double',
  })
  r++
  applyRow(ws, r++, {
    label: 'Verificação',
    style: 'check',
    formula_c: `C${ROW_TOTAL_ASSETS}-C${ROW_TOTAL_LE}`,
    formula_d: `D${ROW_TOTAL_ASSETS}-D${ROW_TOTAL_LE}`,
  })

  // Return row map for excelFiller and ratio sheet references
  return {
    ROW_REVENUE,
    ROW_COGS,
    ROW_SGA,
    ROW_OTHER,
    ROW_DEPRECIATION,
    ROW_INTEREST_EXP,
    ROW_INTEREST_INC,
    ROW_TAXES,
    ROW_GROSS,
    ROW_EBITDA,
    ROW_EBIT,
    ROW_EBT,
    ROW_NET_INCOME,
    ROW_CAPEX,
    ROW_DIVIDENDS,
    ROW_CASH_BEG,
    ROW_CASH,
    ROW_AR,
    ROW_INVENTORIES,
    ROW_PPE,
    ROW_CURRENT_ASSETS,
    ROW_TOTAL_ASSETS,
    ROW_AP,
    ROW_REVOLVING,
    ROW_CURRENT_LIAB,
    ROW_LTD,
    ROW_TOTAL_LIAB,
    ROW_COMMON_EQ,
    ROW_RETAINED,
    ROW_TOTAL_EQUITY,
    ROW_TOTAL_LE,
    ROW_CASH_END,
    ROW_CF_OP_SUB,
    ROW_CF_INV_SUB,
    ROW_CF_FIN_SUB,
  }
}

// ── Build Ratio Calculations sheet ──

function buildRatioCalculations(wb: ExcelJS.Workbook, R: ReturnType<typeof buildFinancialStatements>) {
  const ws = wb.addWorksheet('Cálculo de Rácios')

  ws.getColumn(1).width = 3
  ws.getColumn(2).width = 42
  ws.getColumn(3).width = 20
  ws.getColumn(4).width = 20

  // Helper for ratio rows — alternating subtle tint for readability
  let ratioRowIndex = 0
  const RATIO_ALT_FILL: ExcelJS.FillPattern = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF9FAFB' },
  }

  function ratioRow(row: number, label: string, formulaC: string, formulaD: string, fmt: string) {
    const r = ws.getRow(row)
    r.getCell(2).value = label
    r.getCell(2).font = LABEL_FONT
    // Subtle zebra striping
    if (ratioRowIndex % 2 === 1) {
      for (let c = 1; c <= 4; c++) {
        r.getCell(c).fill = RATIO_ALT_FILL
      }
    }
    ratioRowIndex++
    if (formulaC) {
      r.getCell(3).value = { formula: formulaC } as ExcelJS.CellFormulaValue
      r.getCell(3).numFmt = fmt
    }
    if (formulaD) {
      r.getCell(4).value = { formula: formulaD } as ExcelJS.CellFormulaValue
      r.getCell(4).numFmt = fmt
    }
  }

  function sectionHeader(row: number, title: string) {
    const r = ws.getRow(row)
    for (let c = 1; c <= 4; c++) {
      r.getCell(c).fill = DARK_FILL
      r.getCell(c).font = SECTION_FONT
    }
    r.getCell(2).value = title
    r.height = 28
  }

  function colHeaders(row: number) {
    const r = ws.getRow(row)
    for (let c = 1; c <= 4; c++) {
      r.getCell(c).fill = SUBSECTION_FILL
      r.getCell(c).font = SUBSECTION_FONT
    }
    r.getCell(2).value = ''
    r.getCell(3).value = 'Ano Anterior'
    r.getCell(3).alignment = { horizontal: 'right' }
    r.getCell(4).value = 'Ano Corrente'
    r.getCell(4).alignment = { horizontal: 'right' }
  }

  // Shorthand for referencing FS sheet cells
  const fs = (col: string, row: number) => `${FS_SHEET_REF}!${col}${row}`

  let r = 1

  // ── Profitability ──
  sectionHeader(r++, 'Rácios de Rendibilidade')
  r++
  colHeaders(r++)
  r++

  ratioRow(r, 'Rendibilidade do Capital Próprio (ROE)', `IFERROR(${fs('C', R.ROW_NET_INCOME)}/${fs('C', R.ROW_TOTAL_EQUITY)},0)`, `IFERROR(${fs('D', R.ROW_NET_INCOME)}/${fs('D', R.ROW_TOTAL_EQUITY)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Rendibilidade do Ativo (ROA)', `IFERROR(${fs('C', R.ROW_NET_INCOME)}/${fs('C', R.ROW_TOTAL_ASSETS)},0)`, `IFERROR(${fs('D', R.ROW_NET_INCOME)}/${fs('D', R.ROW_TOTAL_ASSETS)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Margem Bruta', `IFERROR(${fs('C', R.ROW_GROSS)}/${fs('C', R.ROW_REVENUE)},0)`, `IFERROR(${fs('D', R.ROW_GROSS)}/${fs('D', R.ROW_REVENUE)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Margem EBITDA', `IFERROR(${fs('C', R.ROW_EBITDA)}/${fs('C', R.ROW_REVENUE)},0)`, `IFERROR(${fs('D', R.ROW_EBITDA)}/${fs('D', R.ROW_REVENUE)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Margem EBIT', `IFERROR(${fs('C', R.ROW_EBIT)}/${fs('C', R.ROW_REVENUE)},0)`, `IFERROR(${fs('D', R.ROW_EBIT)}/${fs('D', R.ROW_REVENUE)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Margem Líquida', `IFERROR(${fs('C', R.ROW_NET_INCOME)}/${fs('C', R.ROW_REVENUE)},0)`, `IFERROR(${fs('D', R.ROW_NET_INCOME)}/${fs('D', R.ROW_REVENUE)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Taxa Efetiva de Imposto', `IFERROR(-${fs('C', R.ROW_TAXES)}/${fs('C', R.ROW_EBT)},0)`, `IFERROR(-${fs('D', R.ROW_TAXES)}/${fs('D', R.ROW_EBT)},0)`, PCT_FMT)
  r += 2

  // ── Asset Utilization ──
  sectionHeader(r++, 'Rácios de Utilização de Ativos')
  r++
  colHeaders(r++)
  r++

  ratioRow(r, 'Rotação do Ativo', `IFERROR(${fs('C', R.ROW_REVENUE)}/${fs('C', R.ROW_TOTAL_ASSETS)},0)`, `IFERROR(${fs('D', R.ROW_REVENUE)}/${fs('D', R.ROW_TOTAL_ASSETS)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Rotação dos AFT', `IFERROR(${fs('C', R.ROW_REVENUE)}/${fs('C', R.ROW_PPE)},0)`, `IFERROR(${fs('D', R.ROW_REVENUE)}/${fs('D', R.ROW_PPE)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Dias de Clientes', `IFERROR(${fs('C', R.ROW_AR)}*365/${fs('C', R.ROW_REVENUE)},0)`, `IFERROR(${fs('D', R.ROW_AR)}*365/${fs('D', R.ROW_REVENUE)},0)`, DAYS_FMT)
  r++
  ratioRow(r, 'Dias de Inventários', `IFERROR(${fs('C', R.ROW_INVENTORIES)}*365/ABS(${fs('C', R.ROW_COGS)}),0)`, `IFERROR(${fs('D', R.ROW_INVENTORIES)}*365/ABS(${fs('D', R.ROW_COGS)}),0)`, DAYS_FMT)
  r++
  ratioRow(r, 'Dias de Fornecedores', `IFERROR(${fs('C', R.ROW_AP)}*365/ABS(${fs('C', R.ROW_COGS)}),0)`, `IFERROR(${fs('D', R.ROW_AP)}*365/ABS(${fs('D', R.ROW_COGS)}),0)`, DAYS_FMT)
  r++
  const ROW_AR_DAYS = r - 3
  const ROW_INV_DAYS = r - 2
  const ROW_AP_DAYS = r - 1
  ratioRow(r, 'Ciclo de Conversão de Caixa', `C${ROW_AR_DAYS}+C${ROW_INV_DAYS}-C${ROW_AP_DAYS}`, `D${ROW_AR_DAYS}+D${ROW_INV_DAYS}-D${ROW_AP_DAYS}`, DAYS_FMT)
  r += 2

  // ── Leverage ──
  sectionHeader(r++, 'Rácios de Endividamento')
  r++
  colHeaders(r++)
  r++

  ratioRow(r, 'Ativo Total / Capital Próprio', `IFERROR(${fs('C', R.ROW_TOTAL_ASSETS)}/${fs('C', R.ROW_TOTAL_EQUITY)},0)`, `IFERROR(${fs('D', R.ROW_TOTAL_ASSETS)}/${fs('D', R.ROW_TOTAL_EQUITY)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Passivo Total / Capital Próprio', `IFERROR(${fs('C', R.ROW_TOTAL_LIAB)}/${fs('C', R.ROW_TOTAL_EQUITY)},0)`, `IFERROR(${fs('D', R.ROW_TOTAL_LIAB)}/${fs('D', R.ROW_TOTAL_EQUITY)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Dívida / Capital Próprio', `IFERROR((${fs('C', R.ROW_REVOLVING)}+${fs('C', R.ROW_LTD)})/${fs('C', R.ROW_TOTAL_EQUITY)},0)`, `IFERROR((${fs('D', R.ROW_REVOLVING)}+${fs('D', R.ROW_LTD)})/${fs('D', R.ROW_TOTAL_EQUITY)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Dívida / EBITDA', `IFERROR((${fs('C', R.ROW_REVOLVING)}+${fs('C', R.ROW_LTD)})/${fs('C', R.ROW_EBITDA)},0)`, `IFERROR((${fs('D', R.ROW_REVOLVING)}+${fs('D', R.ROW_LTD)})/${fs('D', R.ROW_EBITDA)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Dívida Líquida / EBITDA', `IFERROR((${fs('C', R.ROW_REVOLVING)}+${fs('C', R.ROW_LTD)}-${fs('C', R.ROW_CASH)})/${fs('C', R.ROW_EBITDA)},0)`, `IFERROR((${fs('D', R.ROW_REVOLVING)}+${fs('D', R.ROW_LTD)}-${fs('D', R.ROW_CASH)})/${fs('D', R.ROW_EBITDA)},0)`, RATIO_FMT)
  r += 2

  // ── Liquidity ──
  sectionHeader(r++, 'Rácios de Liquidez')
  r++
  colHeaders(r++)
  r++

  ratioRow(r, 'Liquidez Corrente', `IFERROR(${fs('C', R.ROW_CURRENT_ASSETS)}/${fs('C', R.ROW_CURRENT_LIAB)},0)`, `IFERROR(${fs('D', R.ROW_CURRENT_ASSETS)}/${fs('D', R.ROW_CURRENT_LIAB)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Liquidez Reduzida', `IFERROR((${fs('C', R.ROW_CURRENT_ASSETS)}-${fs('C', R.ROW_INVENTORIES)})/${fs('C', R.ROW_CURRENT_LIAB)},0)`, `IFERROR((${fs('D', R.ROW_CURRENT_ASSETS)}-${fs('D', R.ROW_INVENTORIES)})/${fs('D', R.ROW_CURRENT_LIAB)},0)`, RATIO_FMT)
  r++
  ratioRow(r, 'Cobertura de Juros', `IFERROR(${fs('C', R.ROW_EBITDA)}/ABS(${fs('C', R.ROW_INTEREST_EXP)}),0)`, `IFERROR(${fs('D', R.ROW_EBITDA)}/ABS(${fs('D', R.ROW_INTEREST_EXP)}),0)`, RATIO_FMT)
  r += 2

  // ── Growth ──
  sectionHeader(r++, 'Tendências de Crescimento')
  r++
  colHeaders(r++)
  r++

  ratioRow(r, 'Crescimento da Receita', '', // No previous-previous year
    `IFERROR((${fs('D', R.ROW_REVENUE)}-${fs('C', R.ROW_REVENUE)})/${fs('C', R.ROW_REVENUE)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Crescimento do EBITDA', '', `IFERROR((${fs('D', R.ROW_EBITDA)}-${fs('C', R.ROW_EBITDA)})/${fs('C', R.ROW_EBITDA)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Crescimento do EBIT', '', `IFERROR((${fs('D', R.ROW_EBIT)}-${fs('C', R.ROW_EBIT)})/${fs('C', R.ROW_EBIT)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Crescimento do Resultado Líquido', '', `IFERROR((${fs('D', R.ROW_NET_INCOME)}-${fs('C', R.ROW_NET_INCOME)})/${fs('C', R.ROW_NET_INCOME)},0)`, PCT_FMT)
  r++
  ratioRow(r, 'Crescimento do Ativo Total', '', `IFERROR((${fs('D', R.ROW_TOTAL_ASSETS)}-${fs('C', R.ROW_TOTAL_ASSETS)})/${fs('C', R.ROW_TOTAL_ASSETS)},0)`, PCT_FMT)

  return ws
}

// ── Main ──

async function main() {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'VRC'
  wb.created = new Date()

  const rowMap = buildFinancialStatements(wb)
  buildRatioCalculations(wb, rowMap)

  const outputPath = resolve(__dirname, '../public/templates/financial-analysis-blank.xlsx')
  await wb.xlsx.writeFile(outputPath)

  console.log(`Template generated: ${outputPath}`)
  console.log(`\nRow map for excelFiller.ts:`)
  console.log(JSON.stringify(rowMap, null, 2))
}

main().catch(console.error)
