import { z } from 'zod'
import type { FinancialReportData, YearFinancialData } from '~~/server/types/financial-report'

const bodySchema = z.object({
  extractedData: z.record(z.unknown()),
})

const YEAR_FIELDS: (keyof YearFinancialData)[] = [
  'revenue', 'cogs', 'sga', 'otherOperating', 'depreciation',
  'interestExpense', 'interestIncome', 'taxes',
  'cash', 'accountsReceivable', 'inventories', 'ppe',
  'accountsPayable', 'revolvingCredit', 'longTermDebt',
  'commonEquity', 'retainedEarnings',
  'capex', 'dividends', 'cashBeginning',
]

function computeUserCorrections(
  original: FinancialReportData,
  edited: Record<string, unknown>,
): { field: string, year: string, aiValue: number | null, userValue: number | null }[] {
  const changes: { field: string, year: string, aiValue: number | null, userValue: number | null }[] = []

  for (const yearKey of ['currentYear', 'previousYear'] as const) {
    const origYear = original[yearKey]
    const editYear = (edited as FinancialReportData)[yearKey]
    if (!origYear || !editYear)
      continue

    for (const field of YEAR_FIELDS) {
      const aiVal = origYear[field] ?? null
      const userVal = editYear[field] ?? null
      if (aiVal !== userVal) {
        changes.push({ field, year: yearKey, aiValue: aiVal, userValue: userVal })
      }
    }
  }

  return changes
}

export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const id = getRouterParam(event, 'id') as string
  const analysis = await getReportAnalysisById(id)

  if (analysis.status !== 'pending_review') {
    throw createError({ statusCode: 400, statusMessage: 'Analysis is not pending review' })
  }

  const { extractedData } = await readValidatedBody(event, bodySchema.parse)

  // Compute diff between AI extraction and user-edited data
  const originalData = analysis.extractedData as FinancialReportData | null
  let updatedLogs = analysis.extractionLogs

  if (originalData) {
    const corrections = computeUserCorrections(originalData, extractedData)
    if (corrections.length > 0) {
      // Append user corrections to existing extraction logs
      const existingLogs = updatedLogs ? JSON.parse(updatedLogs) : { entries: [] }
      existingLogs.entries.push({
        timestamp: new Date().toISOString(),
        phase: 'user-correction',
        event: `User corrected ${corrections.length} field${corrections.length === 1 ? '' : 's'}`,
        data: { changes: corrections, totalCorrections: corrections.length },
      })
      updatedLogs = JSON.stringify(existingLogs)
    }
  }

  await updateReportAnalysis(id, {
    status: 'completed',
    extractedData: JSON.stringify(extractedData),
    extractionLogs: updatedLogs ?? undefined,
  })

  return { success: true }
})
