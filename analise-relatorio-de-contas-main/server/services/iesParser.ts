/**
 * Deterministic IES (Informação Empresarial Simplificada) table parser.
 *
 * IES is Portugal's official annual reporting form. Balance sheet pages use
 * a fixed table layout with row codes A5101–A5161. When Docling extracts
 * this table, we can map codes directly to financial fields without OpenAI —
 * 100% accuracy, zero tokens, sub-second execution.
 *
 * Balance sheet code reference (04-A form):
 *   Non-current assets:  A5101–A5111, subtotal A5112
 *   Current assets:      A5113–A5125, subtotal A5126
 *   Total assets:        A5127
 *   Equity:              A5128–A5140, total A5141
 *   Non-current liab.:   A5142–A5146, subtotal A5147
 *   Current liab.:       A5148–A5158, subtotal A5159
 *   Total liabilities:   A5160
 *   Total equity+liab.:  A5161
 */

import type { DoclingPage } from '~~/server/services/docling-parser'
import type { IesDetailRow } from '~~/server/types/financial-report'
import { parsePortugueseNumber } from '~~/server/lib/numberSanitize'

// ── Static IES 04-A balance sheet structure ────────────────────────────
// Fixed layout used to build the full line-by-line detail view.

interface IesStructureEntry {
  code: string | null
  label: string
  type: IesDetailRow['type']
}

const IES_BALANCE_STRUCTURE: IesStructureEntry[] = [
  { code: null, label: 'Activo não corrente', type: 'section' },
  { code: 'A5101', label: 'Activos fixos tangíveis', type: 'item' },
  { code: 'A5102', label: 'Propriedades de investimento', type: 'item' },
  { code: 'A5103', label: 'Goodwill', type: 'item' },
  { code: 'A5104', label: 'Activos intangíveis', type: 'item' },
  { code: 'A5105', label: 'Activos biológicos', type: 'item' },
  { code: 'A5106', label: 'Participações financeiras - método da equivalência patrimonial', type: 'item' },
  { code: 'A5107', label: 'Participações financeiras - outros métodos', type: 'item' },
  { code: 'A5108', label: 'Accionistas/Sócios', type: 'item' },
  { code: 'A5109', label: 'Outros activos financeiros', type: 'item' },
  { code: 'A5110', label: 'Activos por impostos diferidos', type: 'item' },
  { code: 'A5111', label: 'Investimentos financeiros', type: 'item' },
  { code: 'A5112', label: 'Total do Activo Não Corrente', type: 'subtotal' },
  { code: null, label: 'Activo corrente', type: 'section' },
  { code: 'A5113', label: 'Inventários', type: 'item' },
  { code: 'A5114', label: 'Activos biológicos', type: 'item' },
  { code: 'A5115', label: 'Clientes', type: 'item' },
  { code: 'A5116', label: 'Adiantamentos a fornecedores', type: 'item' },
  { code: 'A5117', label: 'Estado e outros entes públicos', type: 'item' },
  { code: 'A5118', label: 'Accionistas/Sócios', type: 'item' },
  { code: 'A5119', label: 'Outras contas a receber', type: 'item' },
  { code: 'A5120', label: 'Diferimentos', type: 'item' },
  { code: 'A5121', label: 'Activos financeiros detidos para negociação', type: 'item' },
  { code: 'A5122', label: 'Outros activos financeiros', type: 'item' },
  { code: 'A5123', label: 'Activos não correntes detidos para venda', type: 'item' },
  { code: 'A5124', label: 'Outros activos correntes', type: 'item' },
  { code: 'A5125', label: 'Caixa e depósitos bancários', type: 'item' },
  { code: 'A5126', label: 'Total do Activo Corrente', type: 'subtotal' },
  { code: 'A5127', label: 'TOTAL DO ACTIVO', type: 'total' },
  { code: null, label: 'Capital Próprio', type: 'section' },
  { code: 'A5128', label: 'Capital realizado', type: 'item' },
  { code: 'A5129', label: 'Acções (quotas) próprias', type: 'item' },
  { code: 'A5130', label: 'Outros instrumentos de capital próprio', type: 'item' },
  { code: 'A5131', label: 'Prémios de emissão', type: 'item' },
  { code: 'A5132', label: 'Reservas legais', type: 'item' },
  { code: 'A5133', label: 'Outras reservas', type: 'item' },
  { code: 'A5134', label: 'Resultados transitados', type: 'item' },
  { code: 'A5135', label: 'Ajustamentos em activos financeiros', type: 'item' },
  { code: 'A5136', label: 'Excedentes de revalorização', type: 'item' },
  { code: 'A5137', label: 'Outras variações no capital próprio', type: 'item' },
  { code: 'A5138', label: 'Subtotal Capital Próprio', type: 'subtotal' },
  { code: 'A5139', label: 'Resultado líquido do período', type: 'item' },
  { code: 'A5140', label: 'Dividendos antecipados', type: 'item' },
  { code: 'A5141', label: 'TOTAL DO CAPITAL PRÓPRIO', type: 'total' },
  { code: null, label: 'Passivo não corrente', type: 'section' },
  { code: 'A5142', label: 'Provisões', type: 'item' },
  { code: 'A5143', label: 'Financiamentos obtidos', type: 'item' },
  { code: 'A5144', label: 'Responsabilidades por benefícios pós-emprego', type: 'item' },
  { code: 'A5145', label: 'Passivos por impostos diferidos', type: 'item' },
  { code: 'A5146', label: 'Outras contas a pagar', type: 'item' },
  { code: 'A5147', label: 'Total do Passivo Não Corrente', type: 'subtotal' },
  { code: null, label: 'Passivo corrente', type: 'section' },
  { code: 'A5148', label: 'Fornecedores', type: 'item' },
  { code: 'A5149', label: 'Adiantamentos de clientes', type: 'item' },
  { code: 'A5150', label: 'Estado e outros entes públicos', type: 'item' },
  { code: 'A5151', label: 'Accionistas/Sócios', type: 'item' },
  { code: 'A5152', label: 'Financiamentos obtidos', type: 'item' },
  { code: 'A5153', label: 'Outras contas a pagar', type: 'item' },
  { code: 'A5154', label: 'Diferimentos', type: 'item' },
  { code: 'A5155', label: 'Passivos financeiros detidos para negociação', type: 'item' },
  { code: 'A5156', label: 'Outros passivos financeiros', type: 'item' },
  { code: 'A5157', label: 'Passivos não correntes detidos para venda', type: 'item' },
  { code: 'A5158', label: 'Outros passivos correntes', type: 'item' },
  { code: 'A5159', label: 'Total do Passivo Corrente', type: 'subtotal' },
  { code: 'A5160', label: 'TOTAL DO PASSIVO', type: 'total' },
  { code: 'A5161', label: 'TOTAL DO CAPITAL PRÓPRIO E DO PASSIVO', type: 'total' },
]

// ── IES code → column value extractor ─────────────────────────────────

interface IesRow {
  code: string
  current: number | null
  previous: number | null
}

/**
 * Extract all Portuguese-formatted numbers from a cell that may contain
 * multiple merged values (e.g. "899.327,36 9.934.241,51").
 *
 * Docling sometimes merges two consecutive rows into one cell when the PDF
 * has an individual-item line immediately followed by its subtotal line.
 * This helper splits them so each number can be assigned to the correct code.
 */
function parseAllPortugueseNumbers(cell: string): number[] {
  if (!cell || typeof cell !== 'string') return []
  const s = cell.trim()
  if (!s) return []

  // Fast path: single value (most rows)
  const direct = parsePortugueseNumber(s)
  if (direct !== null) return [direct]

  // Multi-value: match each Portuguese number token individually.
  // Pattern: optional leading '(', 1–3 digits, optional (sep+3 digits)* groups,
  // optional comma+decimals, optional trailing ')'.
  // The separator inside a number is '.' or NBSP or regular space.
  const NUM_RE = /\(?\d{1,3}(?:[.\u00A0 ]\d{3})*(?:,\d+)?\)?/g
  const results: number[] = []
  for (const m of s.matchAll(NUM_RE)) {
    const n = parsePortugueseNumber(m[0])
    if (n !== null) results.push(n)
  }
  return results
}

/**
 * Parse a Docling table from an IES balance sheet page into a code→value map.
 * Returns null if the table doesn't look like IES format.
 *
 * Handles the merged-row patterns that Docling produces for IES PDFs:
 *   • Multi-code cells: "A5127 A5126", "A5137 A5138", "TOTALDO PASSIVO A5159 A5160"
 *   • Multi-value cells: "899.327,36 9.934.241,51" (individual + subtotal merged)
 *   • Code embedded in text: "Adiantamentos de A5149"
 *   • Section header + code: "TOTAL DO CAPITAL PRÓPRIO PASSIVO A5141"
 */
function parseIesTable(rows: string[][]): Map<string, IesRow> | null {
  // Extract every A-code present anywhere in a cell (handles merged/embedded codes)
  function extractCodes(cell: string): string[] {
    return [...(cell.match(/A\d{4}/g) ?? [])]
  }

  // Verify this looks like an IES table: at least 5 rows with recognisable A-codes
  const codeRowCount = rows.filter(r => r.length >= 4 && extractCodes(r[0] ?? '').length > 0).length
  if (codeRowCount < 5) return null

  const map = new Map<string, IesRow>()

  // Only set the first occurrence of each code (first-in-wins keeps individual row
  // values rather than being overwritten by a later SOMA/TOTAL row for the same code)
  function setEntry(code: string, current: number | null, previous: number | null) {
    if (!map.has(code)) {
      map.set(code, { code, current, previous })
    }
  }

  for (const row of rows) {
    if (row.length < 4) continue
    const codes = extractCodes(row[0] ?? '')
    if (codes.length === 0) continue

    const noteLC = (row[2] ?? '').toLowerCase()
    const isSoma = noteLC.includes('soma')

    // Parse all numbers from the value columns (handles merged value cells)
    const currentNums = parseAllPortugueseNumbers(row[3] ?? '')
    const previousNums = parseAllPortugueseNumbers(row[4] ?? '')
    const currentFirst = currentNums[0] ?? null
    const currentSecond = currentNums[1] ?? null
    const previousFirst = previousNums[0] ?? null

    if (codes.length === 1) {
      const code = codes[0]
      setEntry(code, currentFirst, previousFirst)

      // When the note says "SOMA" and the cell has a second number, Docling has
      // merged the individual-item row with its subtotal row into one cell.
      // The second number is the subtotal that belongs to the next sequential code
      // (e.g. A5125 cash + A5126 current-assets SOMA → both in one cell).
      if (isSoma && currentSecond !== null) {
        const codeNum = parseInt(code.slice(1), 10)
        if (!Number.isNaN(codeNum)) {
          const nextCode = `A${codeNum + 1}`
          setEntry(nextCode, currentSecond, previousNums[1] ?? null)
        }
      }
    }
    else {
      // Multiple codes in col[0]:
      //   • SOMA rows  → value belongs to the last  code (the aggregate)
      //   • other rows → value belongs to the first code (TOTAL, header, etc.)
      const primaryIdx = isSoma ? codes.length - 1 : 0
      setEntry(codes[primaryIdx]!, currentFirst, previousFirst)
    }
  }

  // Second pass: recover values from "orphaned" rows — rows where col[0] is empty
  // but col[3] has a value, immediately before a multi-code SOMA row.
  // Example: ["", "Outras variações no capital próprio", "(N, S, M)", "240.632,73", ""]
  //          ["A5137 A5138", "", "SOMA", "3.914.099,68", "0,00"]
  // → the 240.632,73 belongs to A5137 (the first code of the following SOMA row).
  for (let i = 0; i < rows.length - 1; i++) {
    const row = rows[i]!
    const nextRow = rows[i + 1]!
    if (row.length < 4 || nextRow.length < 4) continue

    // Row has no code but has a value
    if (extractCodes(row[0] ?? '').length !== 0) continue
    const orphanVal = (row[3] ?? '').trim()
    if (!orphanVal) continue

    // Next row is a multi-code SOMA row
    const nextCodes = extractCodes(nextRow[0] ?? '')
    const nextNote = (nextRow[2] ?? '').toLowerCase()
    if (nextCodes.length < 2 || !nextNote.includes('soma')) continue

    // Assign the orphaned value to the first code of the SOMA row
    const firstCode = nextCodes[0]!
    if (!map.has(firstCode)) {
      const orphanNums = parseAllPortugueseNumbers(orphanVal)
      const orphanPrevNums = parseAllPortugueseNumbers(row[4] ?? '')
      map.set(firstCode, { code: firstCode, current: orphanNums[0] ?? null, previous: orphanPrevNums[0] ?? null })
    }
  }

  return map.size > 0 ? map : null
}

/** Get a value from the IES map, returning null if not found or zero. */
function get(map: Map<string, IesRow>, code: string, year: 'current' | 'previous'): number | null {
  return map.get(code)?.[year] ?? null
}

/** Sum multiple IES codes, ignoring null/missing. */
function sumCodes(map: Map<string, IesRow>, codes: string[], year: 'current' | 'previous'): number | null {
  const values = codes.map(c => get(map, c, year)).filter((v): v is number => v !== null && v !== 0)
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) : null
}

/**
 * Build the full line-by-line IES balance sheet detail rows from the parsed code map.
 * Uses the static IES_BALANCE_STRUCTURE so the order and labels are always correct.
 */
function buildDetailedBalanceSheet(map: Map<string, IesRow>): IesDetailRow[] {
  return IES_BALANCE_STRUCTURE.map(entry => ({
    code: entry.code,
    label: entry.label,
    currentYear: entry.code ? (get(map, entry.code, 'current') ?? null) : null,
    previousYear: entry.code ? (get(map, entry.code, 'previous') ?? null) : null,
    type: entry.type,
  }))
}

// ── Balance sheet extraction ───────────────────────────────────────────

export interface IesBalanceSheet {
  currentYear: {
    cash: number | null
    accountsReceivable: number | null
    inventories: number | null
    ppe: number | null
    accountsPayable: number | null
    revolvingCredit: number | null
    longTermDebt: number | null
    commonEquity: number | null
    retainedEarnings: number | null
  }
  previousYear: {
    cash: number | null
    accountsReceivable: number | null
    inventories: number | null
    ppe: number | null
    accountsPayable: number | null
    revolvingCredit: number | null
    longTermDebt: number | null
    commonEquity: number | null
    retainedEarnings: number | null
  }
  crossCheck: {
    currentYear: { totalAssets: number | null, totalLiabilities: number | null, totalEquity: number | null }
    previousYear: { totalAssets: number | null, totalLiabilities: number | null, totalEquity: number | null }
  }
  /** Full line-by-line detail rows built from the static IES structure */
  detailedBalanceSheet: IesDetailRow[]
}

/**
 * Attempt to extract balance sheet data directly from IES-coded Docling tables.
 * Returns null if the provided pages don't contain recognizable IES tables.
 */
export function tryExtractIesBalanceSheet(
  doclingPages: DoclingPage[],
  balanceSheetPageIndices: number[],
): IesBalanceSheet | null {
  // Collect all rows from relevant pages
  const allRows: string[][] = []
  for (const idx of balanceSheetPageIndices) {
    const page = doclingPages.find(p => p.pageNumber === idx + 1)
    if (!page) continue
    for (const table of page.tables) {
      if (table.rows.length > 0) {
        allRows.push(...table.rows)
      }
    }
  }

  // Fallback: when the page-index lookup found nothing (happens with small-pdf-skip
  // classification where indices like [0] don't match the actual Docling pageNumber,
  // e.g. when Docling only processed page 5 of a 66-page PDF), scan ALL docling pages.
  // parseIesTable() validates IES format before accepting, so false positives are safe.
  if (allRows.length === 0) {
    for (const page of doclingPages) {
      for (const table of page.tables) {
        if (table.rows.length > 0) {
          allRows.push(...table.rows)
        }
      }
    }
  }

  if (allRows.length === 0) return null

  const map = parseIesTable(allRows)
  if (!map) return null

  // ── Helper function to build one year ──────────────────────────
  function buildYear(year: 'current' | 'previous') {
    // cash: A5125
    const cash = get(map, 'A5125', year)

    // inventories: A5113 + A5114 (activos biológicos correntes)
    const inv113 = get(map, 'A5113', year)
    const inv114 = get(map, 'A5114', year)
    const inventories = (inv113 ?? 0) + (inv114 ?? 0) || null

    // ppe: A5112 SOMA (total non-current assets) — prefer subtotal row
    const ppe = get(map, 'A5112', year)
      ?? sumCodes(map, ['A5101', 'A5102', 'A5103', 'A5104', 'A5105', 'A5106', 'A5107', 'A5108', 'A5109', 'A5110', 'A5111'], year)

    // accountsReceivable: A5126 SOMA (total current) - cash - inventories
    // Prefer formula over enumeration to avoid missing codes
    const currentAssetsSoma = get(map, 'A5126', year)
    let accountsReceivable: number | null = null
    if (currentAssetsSoma !== null && cash !== null) {
      accountsReceivable = currentAssetsSoma - (cash ?? 0) - (inventories ?? 0)
    }
    else {
      // Fallback: sum individual codes
      accountsReceivable = sumCodes(map, ['A5115', 'A5116', 'A5117', 'A5118', 'A5119', 'A5120', 'A5121', 'A5122', 'A5123', 'A5124'], year)
    }

    // longTermDebt: A5147 SOMA (total non-current liabilities)
    const longTermDebt = get(map, 'A5147', year)
      ?? sumCodes(map, ['A5142', 'A5143', 'A5144', 'A5145', 'A5146'], year)

    // revolvingCredit: A5152 (current financiamentos obtidos only)
    const revolvingCredit = get(map, 'A5152', year)

    // accountsPayable: A5159 SOMA (total current liabilities) - revolvingCredit
    //
    // Docling frequently merges the "A5159 SOMA" row with the "A5160 TOTAL DO PASSIVO"
    // label, storing A5160 in the map instead of A5159. To be robust, also compute
    // currentLiabSoma from individual line items — this includes A5149 which is now
    // properly captured from "Adiantamentos de A5149" embedded-code rows.
    const ALL_CURR_LIAB_CODES = ['A5148', 'A5149', 'A5150', 'A5151', 'A5152', 'A5153', 'A5154', 'A5155', 'A5156', 'A5157', 'A5158']
    const currentLiabSoma = get(map, 'A5159', year)
      ?? sumCodes(map, ALL_CURR_LIAB_CODES, year)
    let accountsPayable: number | null = null
    if (currentLiabSoma !== null) {
      accountsPayable = currentLiabSoma - (revolvingCredit ?? 0)
    }
    else {
      // Last fallback: sum without revolvingCredit
      accountsPayable = sumCodes(map, ['A5148', 'A5149', 'A5150', 'A5151', 'A5153', 'A5154', 'A5155', 'A5156', 'A5157', 'A5158'], year)
    }

    // commonEquity: A5128 (capital realizado/subscrito)
    const commonEquity = get(map, 'A5128', year)

    // retainedEarnings: A5141 (total CP) - commonEquity
    // A5141 is now properly captured from "TOTAL DO CAPITAL PRÓPRIO ... A5141" rows.
    const totalEquity = get(map, 'A5141', year)
    let retainedEarnings: number | null = null
    if (totalEquity !== null && commonEquity !== null) {
      retainedEarnings = totalEquity - commonEquity
    }
    else {
      // Fallback: sum individual equity codes (excluding A5128 and A5138/A5141 subtotals)
      retainedEarnings = sumCodes(map, ['A5129', 'A5130', 'A5131', 'A5132', 'A5133', 'A5134', 'A5135', 'A5136', 'A5137', 'A5139', 'A5140'], year)
    }

    return { cash, accountsReceivable, inventories, ppe, accountsPayable, revolvingCredit, longTermDebt, commonEquity, retainedEarnings }
  }

  // Helper: derive total liabilities from non-current + current subtotals.
  // A5160 may be mapped to the wrong value when Docling merges the "A5159 SOMA"
  // row with the "TOTAL DO PASSIVO A5160" label. Computing from A5147 + A5159
  // (or their individual-code sums) is always reliable.
  function deriveTotalLiabilities(year: 'current' | 'previous'): number | null {
    const ncl = get(map, 'A5147', year)
      ?? sumCodes(map, ['A5142', 'A5143', 'A5144', 'A5145', 'A5146'], year)
    const ALL_CURR_LIAB_CODES = ['A5148', 'A5149', 'A5150', 'A5151', 'A5152', 'A5153', 'A5154', 'A5155', 'A5156', 'A5157', 'A5158']
    const cl = get(map, 'A5159', year)
      ?? sumCodes(map, ALL_CURR_LIAB_CODES, year)
    if (ncl !== null && cl !== null) return ncl + cl
    // Final fallback if A5160 happened to get the right value
    return get(map, 'A5160', year)
  }

  return {
    currentYear: buildYear('current'),
    previousYear: buildYear('previous'),
    crossCheck: {
      currentYear: {
        totalAssets: get(map, 'A5127', 'current'),
        totalLiabilities: deriveTotalLiabilities('current'),
        totalEquity: get(map, 'A5141', 'current'),
      },
      previousYear: {
        totalAssets: get(map, 'A5127', 'previous'),
        totalLiabilities: deriveTotalLiabilities('previous'),
        totalEquity: get(map, 'A5141', 'previous'),
      },
    },
    detailedBalanceSheet: buildDetailedBalanceSheet(map),
  }
}
