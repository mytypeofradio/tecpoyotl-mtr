import { describe, expect, it } from 'vite-plus/test'

import { checkPost } from '../shared/validate'
import { errorLine } from './locate'

const post = `---
publishAt: 2026-12-12T09:00:00-06:00
channels: [bluesky, x, instagram]
media:
  - src: media/ep42/cover.jpg
    alt: ''
text:
  x: |
    Short for X
---

Body starts here
`

describe('errorLine', () => {
  it('points a text error at the body when the channel has no override', () => {
    expect(errorLine(post, 'bluesky: text is 310 characters, the limit is 300')).toBe(12)
  })

  it("points a text error at the channel's override", () => {
    expect(errorLine(post, 'x: text is 300 characters, the limit is 280')).toBe(8)
  })

  it('points a media error at media, or channels without it', () => {
    expect(errorLine(post, 'x: 5 images, the limit is 4')).toBe(5)
    const noMedia = '---\nchannels: [instagram]\n---\nHola\n'
    expect(errorLine(noMedia, 'instagram: needs an image or a video')).toBe(2)
  })

  it('points nothing-to-post at the body', () => {
    const empty = '---\nchannels: [x]\n---\n'
    expect(errorLine(empty, 'x: nothing to post (no text and no media)')).toBe(4)
  })

  it('points a field error at that field', () => {
    expect(errorLine(post, 'media.0.alt: alt text is required')).toBe(6)
    expect(errorLine(post, 'publishAt: must be an ISO time with a UTC offset')).toBe(2)
  })

  it('points an unknown key at that key', () => {
    const typo = '---\nchannels: [x]\nlnk: https://example.com\n---\nHola\n'
    const result = checkPost('typo', typo)
    expect(result.ok).toBe(false)
    const message = result.ok ? '' : result.errors[0]!
    expect(errorLine(typo, message)).toBe(3)
  })

  it('points invalid YAML at the line the parser names', () => {
    const broken = '---\nchannels: [x]\nlink: "open\n---\nHola\n'
    const result = checkPost('broken', broken)
    const message = result.ok ? '' : result.errors[0]!
    expect(message).toMatch(/^invalid YAML/)
    expect(errorLine(broken, message)).toBeGreaterThanOrEqual(3)
  })

  it('falls back to line 1', () => {
    expect(errorLine('no front matter', 'missing frontmatter')).toBe(1)
    expect(errorLine(post, 'filename: use only letters')).toBe(1)
  })
})
