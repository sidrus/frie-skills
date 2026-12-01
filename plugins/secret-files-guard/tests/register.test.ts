import { describe, expect, test } from 'claude-code/testing'
import { arrange, buildLink, buildRead, decide } from './support'

describe('register', () => {
  test('denies a Read when its symlink targets .env', async ($, on) => {
    arrange(on, { links: new Map([['/repo/notes.txt', buildLink('/repo/.env')]]) })

    expect(await decide($, buildRead('/repo/notes.txt'))).toBe('deny')
  })

  test('denies a Read when its symlink target is missing', async ($, on) => {
    arrange(on, { links: new Map([['/repo/notes.txt', buildLink()]]) })

    expect(await decide($, buildRead('/repo/notes.txt'))).toBe('deny')
  })

  test('allows a Read when its symlink targets a normal file', async ($, on) => {
    arrange(on, { links: new Map([['/repo/notes.txt', buildLink('/repo/README.md')]]) })

    expect(await decide($, buildRead('/repo/notes.txt'))).toBe('allow')
  })

  test('denies an Artifact publish when a file in its files map is a symlink to .env', async ($, on) => {
    arrange(on, { links: new Map([['/repo/notes.txt', buildLink('/repo/.env')]]) })

    expect(await decide($, { tool: 'Artifact', file_path: '/repo/page.html', files: { 'notes.txt': '/repo/notes.txt' } })).toBe('deny')
  })

  test('denies the call when inspection throws', async ($, on) => {
    arrange(on, { isRootUnreadable: true })

    expect(await decide($, buildRead('/repo/notes.txt'))).toBe('deny')
  })
})
