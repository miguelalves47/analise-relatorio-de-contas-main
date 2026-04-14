import type { FinancialReportData, YearFinancialData } from '~~/server/types/financial-report'
import { resolve } from 'node:path'
import ExcelJS from 'exceljs'

/**
 * Cell mapping: maps a field from YearFinancialData to an Excel cell address
 * in the "Demonstrações Financeiras" sheet.
 *
 * Column C = previous year (Ano Anterior), Column D = current year (Ano Corrente)
 */
interface CellMapping {
  field: keyof YearFinancialData
  row: number
}

const DATA_ROWS: CellMapping[] = [
  // Income Statement
  { field: 'revenue', row: 5 },
  { field: 'cogs', row: 6 },
  { field: 'sga', row: 9 },
  { field: 'otherOperating', row: 10 },
  { field: 'depreciation', row: 13 },
  { field: 'interestExpense', row: 16 },
  { field: 'interestIncome', row: 17 },
  { field: 'taxes', row: 20 },

  // Balance Sheet — Assets
  { field: 'cash', row: 60 },
  { field: 'accountsReceivable', row: 61 },
  { field: 'inventories', row: 62 },
  { field: 'ppe', row: 65 },

  // Balance Sheet — Liabilities
  { field: 'accountsPayable', row: 72 },
  { field: 'revolvingCredit', row: 73 },
  { field: 'longTermDebt', row: 76 },

  // Balance Sheet — Equity
  { field: 'commonEquity', row: 82 },
  { field: 'retainedEarnings', row: 83 },

  // Cash Flow
  { field: 'capex', row: 38 },
  { field: 'dividends', row: 44 },
  { field: 'cashBeginning', row: 49 },
]

const PREV_YEAR_COL = 'C'
const CURR_YEAR_COL = 'D'

/**
 * Fill the Excel template with extracted financial data.
 * Returns a Buffer of the filled XLSX file.
 */
export async function fillExcelTemplate(data: FinancialReportData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  const templatePath = resolve(process.cwd(), 'public/templates/financial-analysis-blank.xlsx')

  await workbook.xlsx.readFile(templatePath)

  const sheet = workbook.getWorksheet('Demonstrações Financeiras')
  if (!sheet) {
    throw new Error('Demonstrações Financeiras sheet not found in template')
  }

  // Fill previous year data (column C)
  fillYearData(sheet, PREV_YEAR_COL, data.previousYear)

  // Fill current year data (column D)
  fillYearData(sheet, CURR_YEAR_COL, data.currentYear)

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

function fillYearData(
  sheet: ExcelJS.Worksheet,
  column: string,
  yearData: YearFinancialData,
) {
  for (const mapping of DATA_ROWS) {
    const value = yearData[mapping.field]
    if (value !== null && value !== undefined) {
      const cell = sheet.getCell(`${column}${mapping.row}`)
      // Only write to non-formula cells
      if (cell.type !== ExcelJS.ValueType.Formula) {
        cell.value = value
      }
    }
  }
}
