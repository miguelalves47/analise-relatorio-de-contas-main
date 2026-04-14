/**
 * Simulated parse test — tests the assemblePageText logic against
 * synthetic Portuguese financial table data to identify weak points.
 *
 * Run: npx tsx test-parse-simulation.ts
 */

// ── Replicate the core assemblePageText logic from server.ts ──

interface TextItemPos {
  str: string
  x: number
  y: number
}

function assemblePageText(items: TextItemPos[], pageWidth: number): string {
  if (items.length === 0) return ''

  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x)

  const Y_TOLERANCE = 3
  const lines: TextItemPos[][] = []
  let currentLine: TextItemPos[] = [sorted[0]]
  let currentLineY = sorted[0].y

  for (let i = 1; i < sorted.length; i++) {
    const item = sorted[i]
    if (Math.abs(item.y - currentLineY) <= Y_TOLERANCE) {
      currentLine.push(item)
    } else {
      lines.push(currentLine)
      currentLine = [item]
      currentLineY = item.y
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine)
  }

  const CHARS_PER_LINE = 120
  const charWidth = pageWidth / CHARS_PER_LINE

  return lines.map((line) => {
    const sortedLine = [...line].sort((a, b) => a.x - b.x)
    let text = ''
    let currentCharPos = 0

    for (const item of sortedLine) {
      const targetCharPos = Math.round(item.x / charWidth)
      const spaces = Math.max(1, targetCharPos - currentCharPos)
      text += ' '.repeat(spaces)
      text += item.str
      currentCharPos = targetCharPos + item.str.length
    }

    return text.trimEnd()
  }).join('\n')
}

// ── Test scenarios ──

const PAGE_WIDTH = 595 // standard A4 PDF width in points

interface TestScenario {
  name: string
  description: string
  items: TextItemPos[]
  expectedPatterns: string[]  // substrings that should appear in the output
  expectedProblems: string[]  // known issues to highlight
}

const scenarios: TestScenario[] = [

  // ── Scenario 1: Standard Portuguese DR table with 2 year columns ──
  {
    name: 'Standard DR Table (Demonstração de Resultados)',
    description: 'A typical Portuguese income statement with labels on left, 2024 and 2023 columns on right',
    items: [
      // Header row
      { str: 'Demonstração Individual dos Resultados por Naturezas', x: 100, y: 20 },
      { str: '2024', x: 400, y: 40 },
      { str: '2023', x: 500, y: 40 },
      // Revenue line
      { str: 'Vendas e serviços prestados', x: 30, y: 60 },
      { str: '49.481.903,72', x: 380, y: 60 },
      { str: '56.164.076,30', x: 480, y: 60 },
      // COGS
      { str: 'Custo das mercadorias vendidas e das matérias consumidas', x: 30, y: 75 },
      { str: '(39.952.065,58)', x: 375, y: 75 },
      { str: '(47.138.194,00)', x: 475, y: 75 },
      // FSE
      { str: 'Fornecimento e serviços externos', x: 30, y: 90 },
      { str: '3.245.621,34', x: 380, y: 90 },
      { str: '2.998.412,67', x: 480, y: 90 },
      // Gastos com pessoal
      { str: 'Gastos com o pessoal', x: 30, y: 105 },
      { str: '3.149.463,22', x: 380, y: 105 },
      { str: '2.970.073,62', x: 480, y: 105 },
      // Net income
      { str: 'Resultado líquido do período', x: 30, y: 200 },
      { str: '1.075.604,93', x: 380, y: 200 },
      { str: '1.513.802,18', x: 480, y: 200 },
    ],
    expectedPatterns: ['Vendas e serviços prestados', '49.481.903,72', '56.164.076,30', 'Resultado líquido'],
    expectedProblems: [],
  },

  // ── Scenario 2: Numbers very close together (column merging risk) ──
  {
    name: 'Tight Column Spacing',
    description: 'Numbers from 2024 and 2023 columns very close in X coordinates — risk of merging into one column',
    items: [
      { str: 'Rubricas', x: 30, y: 20 },
      { str: '2024', x: 370, y: 20 },
      { str: '2023', x: 420, y: 20 },
      // Values very close in X
      { str: 'Clientes', x: 30, y: 40 },
      { str: '28.713.675,06', x: 350, y: 40 },
      { str: '30.395.173,66', x: 415, y: 40 },
      // Even tighter
      { str: 'Inventários', x: 30, y: 55 },
      { str: '18.424.399,10', x: 355, y: 55 },
      { str: '20.412.252,11', x: 410, y: 55 },
    ],
    expectedPatterns: ['28.713.675,06', '30.395.173,66'],
    expectedProblems: ['Numbers may merge if X gap < charWidth threshold'],
  },

  // ── Scenario 3: Scanned PDF (no text layer) ──
  {
    name: 'Scanned PDF — No Text Items',
    description: 'PDF is a scanned image with no embedded text layer',
    items: [],
    expectedPatterns: [],
    expectedProblems: ['Empty output — completely reliant on ImageMagick rendering + GPT vision'],
  },

  // ── Scenario 4: Multi-line row labels ──
  {
    name: 'Multi-line Row Labels (Wrapped Text)',
    description: 'A long Portuguese label that wraps across 2 lines, but the number is on the first Y line only',
    items: [
      { str: 'Ganhos/Perdas imputados de subsidiárias,', x: 30, y: 80 },
      { str: 'associadas e empreendimentos conjuntos', x: 30, y: 92 },  // +12 Y
      { str: '0,00', x: 400, y: 80 },
      { str: '0,00', x: 500, y: 80 },
    ],
    expectedPatterns: ['Ganhos/Perdas imputados de subsidiárias,', '0,00'],
    expectedProblems: ['Second label line is on its own row — GPT may not associate it with the number'],
  },

  // ── Scenario 5: Negative numbers in different formats ──
  {
    name: 'Negative Numbers — Multiple Formats',
    description: 'Portuguese reports use (valor), -valor, or red text for negatives',
    items: [
      { str: 'Provisões', x: 30, y: 60 },
      { str: '(15.234,56)', x: 400, y: 60 },
      { str: '-15.234,56', x: 500, y: 60 },
      { str: 'Imparidades', x: 30, y: 75 },
      { str: '-', x: 400, y: 75 },  // dash meaning zero
      { str: '0', x: 500, y: 75 },
    ],
    expectedPatterns: ['(15.234,56)', '-15.234,56'],
    expectedProblems: ['Dash "-" as zero — GPT must interpret correctly', 'Parentheses format vs dash format inconsistency'],
  },

  // ── Scenario 6: Y-coordinate jitter (OCR or pdfjs alignment issues) ──
  {
    name: 'Y-Coordinate Jitter',
    description: 'Items on the same logical row have slightly different Y values — beyond Y_TOLERANCE=3',
    items: [
      { str: 'Total do Ativo', x: 30, y: 100 },
      { str: '70.619.806,83', x: 400, y: 103.5 },  // 3.5 diff — exceeds tolerance!
      { str: '71.246.635,98', x: 500, y: 100.2 },  // OK — within tolerance
    ],
    expectedPatterns: ['Total do Ativo', '70.619.806,83'],
    expectedProblems: ['Y_TOLERANCE=3 may split items from same row if jitter > 3pt — number appears on separate line from label'],
  },

  // ── Scenario 7: Subtotals and Totals with bold/underline (same X as data) ──
  {
    name: 'Subtotals Mixed With Detail Lines',
    description: 'Total lines have same X positions as detail lines — hard to distinguish hierarchy',
    items: [
      { str: 'Caixa e depósitos Bancários', x: 50, y: 50 },
      { str: '262.465,36', x: 400, y: 50 },
      { str: 'Clientes', x: 50, y: 65 },
      { str: '24.567.890,12', x: 400, y: 65 },
      { str: 'Total do Ativo Corrente', x: 30, y: 80 },  // slightly left — like a total
      { str: '47.400.539,52', x: 400, y: 80 },
      { str: 'Ativos Fixos Tangíveis', x: 50, y: 100 },
      { str: '22.123.456,78', x: 400, y: 100 },
      { str: 'Total do Ativo', x: 20, y: 120 },
      { str: '70.619.806,83', x: 400, y: 120 },
    ],
    expectedPatterns: ['Total do Ativo', '70.619.806,83', 'Caixa e depósitos Bancários'],
    expectedProblems: ['No visual hierarchy — text has no bold/font-size info, subtotals look like any other line'],
  },

  // ── Scenario 8: Mixed text fragments from pdfjs ──
  {
    name: 'Fragmented Text Items',
    description: 'pdfjs sometimes returns a label split into multiple small text items at different X positions',
    items: [
      { str: 'Fornecimento', x: 30, y: 60 },
      { str: 'e', x: 120, y: 60 },
      { str: 'serviços', x: 132, y: 60 },
      { str: 'externos', x: 178, y: 60 },
      { str: '3.245.621,34', x: 400, y: 60 },
    ],
    expectedPatterns: ['Fornecimento', 'serviços', 'externos', '3.245.621,34'],
    expectedProblems: ['Label split into 4 fragments — variable spacing may confuse GPT extraction'],
  },

  // ── Scenario 9: Multiple tables on the same page ──
  {
    name: 'Two Tables on One Page',
    description: 'Balance sheet Ativo table and Passivo+CP table both on same page — common in Portuguese reports',
    items: [
      // Ativo section
      { str: 'ATIVO', x: 30, y: 20 },
      { str: '31/12/2024', x: 380, y: 20 },
      { str: '31/12/2023', x: 480, y: 20 },
      { str: 'Caixa e depósitos Bancários', x: 50, y: 40 },
      { str: '262.465,36', x: 400, y: 40 },
      { str: '761.781,59', x: 500, y: 40 },
      { str: 'Total do Ativo', x: 30, y: 180 },
      { str: '70.619.806,83', x: 390, y: 180 },
      { str: '71.246.635,98', x: 490, y: 180 },
      // Passivo section — on same page
      { str: 'CAPITAL PRÓPRIO E PASSIVO', x: 30, y: 220 },
      { str: '31/12/2024', x: 380, y: 220 },
      { str: '31/12/2023', x: 480, y: 220 },
      { str: 'Fornecedores', x: 50, y: 250 },
      { str: '8.234.567,90', x: 400, y: 250 },
      { str: '7.891.234,56', x: 500, y: 250 },
      { str: 'Total do Capital Próprio e do Passivo', x: 30, y: 400 },
      { str: '70.619.806,83', x: 390, y: 400 },
      { str: '71.246.635,98', x: 490, y: 400 },
    ],
    expectedPatterns: ['ATIVO', 'CAPITAL PRÓPRIO E PASSIVO', 'Total do Ativo', 'Total do Capital Próprio'],
    expectedProblems: ['Both tables on one page — classifier sees ONE page. Parser streams all text linearly, GPT must distinguish sections.'],
  },

  // ── Scenario 10: Thousands unit with small numbers ──
  {
    name: 'Values in Thousands (milhares)',
    description: 'Report header says "em milhares de euros" — numbers look much smaller',
    items: [
      { str: 'Valores expressos em milhares de euros', x: 100, y: 10 },
      { str: 'Vendas e serviços prestados', x: 30, y: 40 },
      { str: '49.482', x: 420, y: 40 },
      { str: '56.164', x: 510, y: 40 },
      { str: 'Resultado líquido do período', x: 30, y: 160 },
      { str: '1.076', x: 430, y: 160 },
      { str: '1.514', x: 520, y: 160 },
    ],
    expectedPatterns: ['milhares de euros', '49.482', '1.076'],
    expectedProblems: ['Number format ambiguity: "49.482" could be 49,482 (units with thousands sep) or 49.482 (thousands→49,482,000). Only context (header) clarifies.'],
  },
]

// ── Run all scenarios ──

console.log('=' .repeat(100))
console.log('PDF RENDERER — PARSE SIMULATION TEST')
console.log('Testing assemblePageText against synthetic Portuguese financial report data')
console.log('=' .repeat(100))

let passCount = 0
let warnCount = 0

for (const scenario of scenarios) {
  console.log(`\n${'─'.repeat(80)}`)
  console.log(`📋 ${scenario.name}`)
  console.log(`   ${scenario.description}`)
  console.log('─'.repeat(80))

  const output = assemblePageText(scenario.items, PAGE_WIDTH)

  if (!output && scenario.items.length === 0) {
    console.log('   [OUTPUT] (empty — no text items)')
  } else {
    console.log('   [OUTPUT]:')
    for (const line of output.split('\n')) {
      console.log(`   | ${line}`)
    }
  }

  // Check expected patterns
  let allPassed = true
  for (const pattern of scenario.expectedPatterns) {
    if (output.includes(pattern)) {
      console.log(`   ✅ Found: "${pattern}"`)
    } else {
      console.log(`   ❌ MISSING: "${pattern}"`)
      allPassed = false
    }
  }

  // Log known problems
  if (scenario.expectedProblems.length > 0) {
    console.log('   ⚠️  Known difficulties:')
    for (const problem of scenario.expectedProblems) {
      console.log(`      → ${problem}`)
      warnCount++
    }
  }

  if (allPassed) passCount++
}

console.log(`\n${'='.repeat(100)}`)
console.log(`RESULTS: ${passCount}/${scenarios.length} scenarios passed pattern checks`)
console.log(`WARNINGS: ${warnCount} known difficulty areas identified`)
console.log('='.repeat(100))

// ── Summary of difficulties ──
console.log(`
╔══════════════════════════════════════════════════════════════════════════════════╗
║                        PDF RENDERER — DIFFICULTY SUMMARY                       ║
╠══════════════════════════════════════════════════════════════════════════════════╣
║                                                                                ║
║ 1. SCANNED PDFs (no text layer)                                     [CRITICAL] ║
║    → assemblePageText returns empty. Fully depends on ImageMagick              ║
║      rendering + GPT-4o vision. No text-based page classification.             ║
║                                                                                ║
║ 2. Y-COORDINATE JITTER (>3pt tolerance)                               [HIGH]   ║
║    → Items on same logical row split into separate lines if Y diff > 3.        ║
║      Common with pdfjs on complex layouts, OCR-generated text layers.          ║
║    → FIX: Increase Y_TOLERANCE to 4-5 or use adaptive tolerance.              ║
║                                                                                ║
║ 3. TIGHT COLUMN SPACING                                              [MEDIUM]  ║
║    → When 2024/2023 value columns are close (<50pts apart), numbers            ║
║      may merge or have minimal spacing in text output.                         ║
║    → GPT can usually still parse, but confidence drops.                        ║
║                                                                                ║
║ 4. FRAGMENTED TEXT ITEMS                                              [MEDIUM]  ║
║    → pdfjs splits labels into multiple fragments at different X.               ║
║      Output has variable spacing: "Fornecimento  e  serviços  externos"        ║
║    → GPT handles this OK, but regex-based parsing would break.                 ║
║                                                                                ║
║ 5. MULTI-LINE LABELS                                                 [MEDIUM]  ║
║    → Long labels wrap across 2+ Y positions. Number on first Y only.           ║
║      Second line appears as standalone text with no number.                    ║
║    → GPT must infer label continuity from context.                             ║
║                                                                                ║
║ 6. NO VISUAL HIERARCHY INFO                                            [LOW]   ║
║    → Bold, font-size, underlines, borders lost in text extraction.             ║
║      Subtotals indistinguishable from detail lines.                            ║
║    → GPT relies on label semantics ("Total do...") to identify totals.         ║
║                                                                                ║
║ 7. NUMBER FORMAT AMBIGUITY (units vs thousands)                        [LOW]   ║
║    → "49.482" = 49,482 EUR (units) or 49,482,000 EUR (thousands).             ║
║      Only header text "em milhares de euros" disambiguates.                    ║
║    → Prompt instructs GPT to check header/footer. Works if text extracted.     ║
║                                                                                ║
║ 8. NEGATIVE NUMBER FORMATS                                             [LOW]   ║
║    → (1.234), -1.234, and dash "-" for zero all coexist.                       ║
║    → Prompt covers all variants. GPT handles well.                             ║
║                                                                                ║
╚══════════════════════════════════════════════════════════════════════════════════╝
`)
