import { isMap, LineCounter, parseDocument } from 'yaml'

import { CHANNELS, type Channel } from '../shared/channels'

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/**
 * The 1-based line of a post file that an error from `checkPost` is about,
 * so an editor (or a GitHub annotation) can point at it:
 * - a channel's text error: its `text.<channel>` override, else the body
 * - a channel's media error: the `media` key, else `channels`
 * - a frontmatter field (`media.0.alt`, `publishAt`, ...): that field
 * - invalid YAML: the line the parser names
 * Anything else, or a path that isn't found, is line 1.
 */
export function errorLine(source: string, message: string): number {
  const match = FRONTMATTER.exec(source)
  if (!match) return 1
  const yamlText = match[1] ?? ''
  /** Frontmatter line n is file line n + 1 (after the opening `---`). */
  const yamlOffset = 1

  const yamlError = /^invalid YAML:.*?at line (\d+)/s.exec(message)
  if (yamlError) return Number(yamlError[1]) + yamlOffset

  const lineCounter = new LineCounter()
  const doc = parseDocument(yamlText, { lineCounter })
  const lineOf = (path: (string | number)[]): number | undefined => {
    const node = doc.getIn(path, true) as { range?: [number, number, number] } | undefined
    if (!node?.range) return undefined
    return lineCounter.linePos(node.range[0]).line + yamlOffset
  }

  const unknownKey = /Unrecognized keys?: "([^"]+)"/.exec(message)
  if (unknownKey) return keyLine(doc, lineCounter, unknownKey[1]!) ?? 1

  const head = message.split(':', 1)[0]!
  if ((CHANNELS as readonly string[]).includes(head)) {
    const channel = head as Channel
    if (/\b(images?|video)\b/.test(message) && !message.includes('nothing to post')) {
      return lineOf(['media']) ?? lineOf(['channels']) ?? 1
    }
    return lineOf(['text', channel]) ?? bodyLine(source, match[0])
  }

  const path = head.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p))
  return lineOf(path) ?? 1
}

/** The first non-blank line after the frontmatter. */
function bodyLine(source: string, frontmatter: string): number {
  const before = frontmatter.split('\n').length - 1
  const rest = source.slice(frontmatter.length).split(/\r?\n/)
  const firstText = rest.findIndex((l) => l.trim() !== '')
  return before + 1 + Math.max(firstText, 0)
}

/** A top-level key's line (for unknown keys, whose value may be null). */
function keyLine(
  doc: ReturnType<typeof parseDocument>,
  lineCounter: LineCounter,
  key: string,
): number | undefined {
  if (!isMap(doc.contents)) return undefined
  for (const pair of doc.contents.items) {
    const k = pair.key as { value?: unknown; range?: [number, number, number] } | null
    if (k?.value === key && k.range) return lineCounter.linePos(k.range[0]).line + 1
  }
  return undefined
}
