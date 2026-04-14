import type { FinancialReportData } from '~~/server/types/financial-report'
import { fillExcelTemplate } from '~~/server/services/excelFiller'

export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const analysis = await getReportAnalysisById(id)

  if (analysis.status !== 'completed' || !analysis.extractedData) {
    throw createError({ statusCode: 400, statusMessage: 'Analysis not completed' })
  }

  const data = JSON.parse(analysis.extractedData) as FinancialReportData
  const buffer = await fillExcelTemplate(data)

  const fileName = `${analysis.title || data.companyName || 'report'}.xlsx`

  setResponseHeaders(event, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${fileName}"`,
  })

  return buffer
})
