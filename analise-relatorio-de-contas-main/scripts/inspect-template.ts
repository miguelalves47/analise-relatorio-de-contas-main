import ExcelJS from 'exceljs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

async function inspectTemplate() {
  const workbook = new ExcelJS.Workbook()
  const templatePath = resolve(__dirname, '../public/templates/financial-analysis-template.xlsx')
  await workbook.xlsx.readFile(templatePath)

  console.log(`\n=== WORKBOOK: ${templatePath} ===`)
  console.log(`Sheets: ${workbook.worksheets.map(ws => ws.name).join(', ')}\n`)

  for (const worksheet of workbook.worksheets) {
    console.log(`\n${'='.repeat(80)}`)
    console.log(`SHEET: "${worksheet.name}" (${worksheet.rowCount} rows, ${worksheet.columnCount} cols)`)
    console.log(`${'='.repeat(80)}`)

    // Check merged cells
    const mergedCells = (worksheet as any)._merges
    if (mergedCells && Object.keys(mergedCells).length > 0) {
      console.log(`\nMerged cells: ${Object.keys(mergedCells).join(', ')}`)
    }

    // Iterate all rows
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const addr = cell.address || `${String.fromCharCode(64 + colNumber)}${rowNumber}`
        const value = cell.value
        const type = cell.type // 0=Null, 1=Merge, 2=Number, 3=String, 4=Date, 5=Hyperlink, 6=Formula, 7=SharedString, 8=RichText, 9=Boolean, 10=Error

        const typeNames: Record<number, string> = {
          0: 'Null', 1: 'Merge', 2: 'Number', 3: 'String', 4: 'Date',
          5: 'Hyperlink', 6: 'Formula', 7: 'SharedString', 8: 'RichText', 9: 'Boolean', 10: 'Error'
        }

        let displayValue: string
        if (cell.type === 6) {
          // Formula cell
          const formula = (value as any)?.formula || ''
          const result = (value as any)?.result
          displayValue = `FORMULA: =${formula} → ${result}`
        } else if (cell.type === 8) {
          // RichText
          const richText = (value as any)?.richText
          displayValue = `RICHTEXT: ${richText?.map((rt: any) => rt.text).join('') || value}`
        } else {
          displayValue = String(value)
        }

        // Check formatting
        const numFmt = cell.numFmt || ''
        const bold = cell.font?.bold ? ' [BOLD]' : ''
        const fill = cell.fill ? ' [FILL]' : ''

        console.log(`  ${addr.padEnd(6)} | ${(typeNames[cell.type] || 'Unknown').padEnd(12)} | ${bold}${fill} ${numFmt ? `[${numFmt}] ` : ''}${displayValue}`)
      })
    })
  }
}

inspectTemplate().catch(console.error)
