// All his tests: node .github/test.mjs
//
// On a slow or busy computer some fail only because he was drawn too late: many files are tested at once. So a file in which one
// failed gets another go, all by itself. What fails again is wrong. On GitHub that is named on the page of the run, with the reason.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const isTest = name => /\.test\.tsx?$/.test(name)
/** Tests a folder and says how it went: the log, and the name of each test that failed, with its file and what was wrong. */
const test = folder => {
  const { stdout, stderr, status } = spawnSync(`claude plugin test "${folder}"`, { shell: true, encoding: 'utf8', maxBuffer: 1 << 28 })
  const lines = `${stdout}${stderr}`.replace(/\u001b\[[\d;]*m/g, '').split(/\r?\n/)
  const failed = []
  let file = ''
  lines.forEach((line, i) => {
    if (/^\S.*\.test\.tsx?:$/.test(line)) file = line.replace(/^.*[\\/]|:$/g, '')
    if (!line.startsWith('(fail)')) return
    const end = lines.findIndex((other, at) => at > i && !other.startsWith('  '))
    failed.push({ file, name: line.slice(7), why: lines.slice(i + 1, end === -1 ? undefined : end).map(other => other.slice(2)).join('\n').trim() })
  })

  return { log: lines.join('\n'), failed, isFine: status === 0 }
}
/** A copy of him with only this one file of tests. */
const alone = file => {
  const folder = mkdtempSync(join(tmpdir(), 'clawd-'))
  for (const one of ['.claude-plugin', 'types', 'tsconfig.json']) cpSync(one, join(folder, one), { recursive: true })
  for (const one of readdirSync('hooks')) if (!isTest(one) || one === file) cpSync(join('hooks', one), join(folder, 'hooks', one), { recursive: true })
  const result = test(folder)
  rmSync(folder, { recursive: true, force: true })

  return result
}
const say = (kind, title, text) => {
  if (process.env.GITHUB_ACTIONS !== 'true') return console.log(`\n${title}\n${text}`)
  const escaped = text.slice(0, 3000).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')
  console.log(`::${kind} title=${title.replace(/[,:]/g, ' ')}::${escaped}`)
}

const all = test('.')
console.log(all.log)
const again = [...new Set(all.failed.map(({ file }) => file))]
// Something went wrong that isn't a test, such as a file that doesn't load, or everything did: another go would be no use.
const isHopeless = !all.isFine && (again.length === 0 || again.includes('') || again.length > 12)
const wrong = isHopeless ? all.failed : again.flatMap(file => alone(file).failed)
wrong.slice(0, 8).forEach(({ file, name, why }) => say('error', `${file} ${name}`, why || 'See the log.'))
if (wrong.length > 8) say('error', `And ${wrong.length - 8} more`, wrong.slice(8).map(({ file, name }) => `${file} ${name}`).join('\n'))
const late = all.failed.filter(({ file }) => !wrong.some(one => one.file === file))
if (late.length > 0) say('notice', 'Only too slow, and fine alone', late.map(({ file, name }) => `${file} ${name}`).join('\n'))
say('notice', 'Tests', all.log.split('\n').filter(line => /^( \d+ (pass|fail)|Ran )/.test(line)).map(line => line.trim()).join('\n'))
process.exitCode = wrong.length > 0 || isHopeless ? 1 : 0
