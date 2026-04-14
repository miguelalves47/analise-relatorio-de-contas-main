/**
 * Structured extraction log collector.
 *
 * Captures every phase of the extraction pipeline for post-analysis:
 * - Page classification results
 * - GPT transcriptions per statement
 * - Raw GPT responses per statement
 * - Validation errors/warnings per attempt
 * - Correction attempt details
 * - Timing information
 */

export interface ExtractionLogEntry {
  timestamp: string
  phase: 'parsing' | 'classification' | 'extraction' | 'validation' | 'correction' | 'pipeline'
  event: string
  data?: Record<string, unknown>
  durationMs?: number
}

export interface ExtractionLogs {
  startedAt: string
  completedAt?: string
  totalDurationMs?: number
  pipelineSummary?: {
    totalPages: number
    parsedTextPages: number
    classificationMethod: 'text' | 'vision' | 'small-pdf-skip'
    doclingPages?: number
    doclingTables?: number
    mode?: 'direct' | 'careful'
    classifiedPages: {
      incomeStatement: number[]
      balanceSheet: number[]
      cashFlow: number[]
    }
    correctionAttempts: number
    finalValidationErrors: number
    finalValidationWarnings: number
  }
  entries: ExtractionLogEntry[]
}

export class ExtractionLogger {
  private logs: ExtractionLogs
  private phaseTimers: Map<string, number> = new Map()

  constructor() {
    this.logs = {
      startedAt: new Date().toISOString(),
      entries: [],
    }
  }

  /** Log an event with optional data */
  log(phase: ExtractionLogEntry['phase'], event: string, data?: Record<string, unknown>) {
    this.logs.entries.push({
      timestamp: new Date().toISOString(),
      phase,
      event,
      data,
    })
  }

  /** Start a timer for a phase */
  startTimer(key: string) {
    this.phaseTimers.set(key, Date.now())
  }

  /** End a timer and log the duration */
  endTimer(key: string, phase: ExtractionLogEntry['phase'], event: string, data?: Record<string, unknown>) {
    const start = this.phaseTimers.get(key)
    const durationMs = start ? Date.now() - start : undefined
    this.phaseTimers.delete(key)

    this.logs.entries.push({
      timestamp: new Date().toISOString(),
      phase,
      event,
      data,
      durationMs,
    })
  }

  /** Log raw parsed text from pdfjs-dist for a page */
  logParsedText(pageNumber: number, text: string, hasText: boolean) {
    this.log('parsing', `Page ${pageNumber} — pdfjs text`, {
      pageNumber,
      hasText,
      textLength: text.length,
      text,
    })
  }

  /** Log Docling extracted tables for a page */
  logDoclingPage(pageNumber: number, tables: { headers: string[], rows: string[][], markdown?: string }[], text: string) {
    this.log('parsing', `Page ${pageNumber} — Docling tables`, {
      pageNumber,
      tableCount: tables.length,
      textLength: text.length,
      tables: tables.map((t, i) => ({
        index: i,
        headerCount: t.headers.length,
        rowCount: t.rows.length,
        headers: t.headers,
        rows: t.rows,
        markdown: t.markdown,
      })),
      text,
    })
  }

  /** Log page classification results */
  logClassification(
    method: 'text' | 'vision' | 'small-pdf-skip',
    classification: { incomeStatement: number[], balanceSheet: number[], cashFlow: number[] },
  ) {
    this.log('classification', `Pages classified via ${method}`, {
      method,
      incomeStatement: classification.incomeStatement.map(i => i + 1),
      balanceSheet: classification.balanceSheet.map(i => i + 1),
      cashFlow: classification.cashFlow.map(i => i + 1),
    })
  }

  /** Log a GPT transcription from extraction */
  logTranscription(statement: string, transcription: string) {
    this.log('extraction', `${statement} transcription`, {
      statement,
      transcription,
    })
  }

  /** Log raw GPT extraction result for a statement */
  logExtractionResult(statement: string, result: Record<string, unknown>) {
    this.log('extraction', `${statement} result`, {
      statement,
      result,
    })
  }

  /** Log validation results */
  logValidation(
    attempt: number,
    errors: { code: string, message: string, severity: string }[],
  ) {
    const criticalErrors = errors.filter(e => e.severity === 'error')
    const warnings = errors.filter(e => e.severity === 'warning')

    this.log('validation', `Validation attempt ${attempt}`, {
      attempt,
      criticalErrorCount: criticalErrors.length,
      warningCount: warnings.length,
      errors: criticalErrors.map(e => ({ code: e.code, message: e.message })),
      warnings: warnings.map(w => ({ code: w.code, message: w.message })),
    })
  }

  /** Log correction attempt */
  logCorrection(attempt: number, errorsSubmitted: number) {
    this.log('correction', `Correction attempt ${attempt}`, {
      attempt,
      errorsSubmitted,
    })
  }

  /** Set pipeline summary at the end */
  finalize(summary: ExtractionLogs['pipelineSummary']) {
    this.logs.completedAt = new Date().toISOString()
    this.logs.totalDurationMs = new Date(this.logs.completedAt).getTime() - new Date(this.logs.startedAt).getTime()
    this.logs.pipelineSummary = summary
  }

  /** Get the serializable logs object */
  getLogs(): ExtractionLogs {
    return this.logs
  }

  /** Serialize to JSON string for DB storage */
  toJSON(): string {
    return JSON.stringify(this.logs)
  }
}
