/**
 * `pnpm validate`: checks posts, status files, config and the Threads token
 * expiry without calling any API. Runs in validate.yml on push, on pull
 * requests and daily. Exits 1 on any error; warnings only print.
 *
 * `pnpm validate:watch` (`--watch`) checks again whenever a file under
 * posts/, media/ or status/ or the config changes, printing one
 * `file:line:col: level: message` line per problem between "validate:
 * checking" and "validate: done" lines. The VS Code task in
 * `.vscode/tasks.json` reads them into the Problems panel.
 */
import { appendFileSync, existsSync, watch } from 'node:fs'
import { join } from 'node:path'

import { checkRepo, formatAnnotations, formatCheckSummary, formatEditorLines } from './check-repo'

const root = process.cwd()

if (process.argv.includes('--watch')) watchRepo()
else checkOnce()

function checkOnce(): void {
  const problems = checkRepo(root, new Date())
  const inActions = process.env.GITHUB_ACTIONS === 'true'

  if (inActions) for (const line of formatAnnotations(problems)) console.log(line)
  const summary = formatCheckSummary(problems)
  console.log(summary)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)

  process.exit(problems.some((p) => p.level === 'error') ? 1 : 0)
}

function watchRepo(): void {
  const run = (): void => {
    console.log('validate: checking')
    try {
      const problems = checkRepo(root, new Date())
      for (const line of formatEditorLines(problems)) console.log(line)
      console.log(`validate: done, ${problems.length} problem(s)`)
    } catch (error) {
      console.log(`validate: done, check failed: ${(error as Error).message}`)
    }
  }

  // Editors save in bursts (temp file, rename, write): check once per burst.
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = (): void => {
    clearTimeout(timer)
    timer = setTimeout(run, 150)
  }

  for (const dir of ['posts', 'media', 'status']) {
    const path = join(root, dir)
    if (existsSync(path)) watch(path, { recursive: true }, schedule)
  }
  // Watch the folder, not the file: a save that replaces the file would end a file watch.
  watch(root, (_event, name) => {
    if (name === 'tecpoyotl.config.json') schedule()
  })

  run()
}
