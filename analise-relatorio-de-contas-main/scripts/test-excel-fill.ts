import type { FinancialReportData } from '../server/types/financial-report'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * Test script: fills the blank template with sample data and saves to tmp/
 * for visual verification.
 */

const sampleData: FinancialReportData = {
  companyName: 'Painel SA',
  fiscalYear: 2024,
  currency: 'EUR',
  unit: 'thousands',

  currentYear: {
    revenue: 500343,
    cogs: -362867,
    sga: -106510,
    otherOperating: -3797,
    depreciation: -10529,
    interestExpense: -2330,
    interestIncome: 152,
    taxes: -4600,

    cash: 6756,
    accountsReceivable: 5614,
    inventories: 47294,
    ppe: 144858,

    accountsPayable: 68859,
    revolvingCredit: 9662,
    longTermDebt: 48132,

    commonEquity: 2943,
    retainedEarnings: 74926,

    capex: -24309,
    dividends: 0,
    cashBeginning: 6867,
  },

  previousYear: {
    revenue: 485873,
    cogs: -351176,
    sga: -101853,
    otherOperating: -650,
    depreciation: -10080,
    interestExpense: -2367,
    interestIncome: 100,
    taxes: -6204,

    cash: 6867,
    accountsReceivable: 5835,
    inventories: 44987,
    ppe: 141136,

    accountsPayable: 63008,
    revolvingCredit: 3920,
    longTermDebt: 54099,

    commonEquity: 2676,
    retainedEarnings: 75122,

    capex: -24915,
    dividends: 0,
    cashBeginning: 4801,
  },
}

// Row mappings matching the new template (columns C/D)
const DATA_ROWS = [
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
] as const

async function testExcelFill() {
  const workbook = new ExcelJS.Workbook()
  const templatePath = resolve(__dirname, '../public/templates/financial-analysis-blank.xlsx')
  await workbook.xlsx.readFile(templatePath)

  const sheet = workbook.getWorksheet('Demonstrações Financeiras')
  if (!sheet)
    throw new Error('Sheet not found')

  // Fill previous year (column C)
  for (const mapping of DATA_ROWS) {
    const value = sampleData.previousYear[mapping.field]
    if (value !== null) {
      const cell = sheet.getCell(`C${mapping.row}`)
      if (cell.type !== ExcelJS.ValueType.Formula) {
        cell.value = value
      }
    }
  }

  // Fill current year (column D)
  for (const mapping of DATA_ROWS) {
    const value = sampleData.currentYear[mapping.field]
    if (value !== null) {
      const cell = sheet.getCell(`D${mapping.row}`)
      if (cell.type !== ExcelJS.ValueType.Formula) {
        cell.value = value
      }
    }
  }

  const outputDir = resolve(__dirname, '../tmp')
  mkdirSync(outputDir, { recursive: true })
  const outputPath = resolve(outputDir, 'test-output.xlsx')
  await workbook.xlsx.writeFile(outputPath)

  console.log(`Test output saved to: ${outputPath}`)
  console.log('Open in Excel to verify values and formulas.')
}

testExcelFill().catch(console.error)
