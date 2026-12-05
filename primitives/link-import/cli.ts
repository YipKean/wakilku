import { readFile } from 'node:fs/promises'
import { extractDraft } from './extract.js'
import { importUrl } from './fetch.js'
import type { ImportResult } from './source.js'

const args = process.argv.slice(2)
let result: ImportResult
if (args.length === 1) {
  result = await importUrl(args[0])
} else if (
  args.length === 4 &&
  args[0] === '--html' &&
  args[2] === '--source'
) {
  try {
    result = await extractDraft(await readFile(args[1], 'utf8'), args[3])
  } catch {
    result = { status: 'failed', reason: 'local_input_error' }
  }
} else {
  result = {
    status: 'failed',
    reason: 'usage: import URL | --html FILE --source URL'
  }
}
console.log(JSON.stringify(result, null, 2))
if (result.status === 'failed') process.exitCode = 1
