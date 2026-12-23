import type { FsEntry, FsStat, On, ToolCallArgs } from 'claude-code'
import { mock, type Engine } from 'claude-code/testing'

export type Call = ToolCallArgs
export type Outcome = 'allow' | 'deny'
export type World = {
  readonly links?: ReadonlyMap<string, FsStat>
  readonly disk?: ReadonlyMap<string, string>
  readonly output?: string
  readonly isRootUnreadable?: boolean
  readonly environment?: Readonly<Record<string, string>>
}

const ROOT = '/repo'
const HOME = '/home/u'
const DRIVE = /^.*?[A-Za-z]:(?=[\\/])/

function normalizePath(path: string): string {
  return path.replace(DRIVE, '').replaceAll('\\', '/')
}

function listChildren(disk: ReadonlyMap<string, string>, folder: string): FsEntry[] {
  const prefix = `${folder}/`
  const children = new Map<string, FsEntry['kind']>()
  for (const path of disk.keys()) {
    if (path.startsWith(prefix)) {
      const [name = '', ...rest] = path.slice(prefix.length).split('/')
      children.set(name, rest.length > 0 ? 'dir' : 'file')
    }
  }
  return [...children].map(([name, kind]) => ({ name, kind, size: 0, mtimeMs: 0, isLink: false }))
}

export function arrange(on: On, world: World) {
  const disk = world.disk ?? new Map<string, string>()
  const links = world.links ?? new Map<string, FsStat>()
  on('tool.call', () => ({ result: world.output ?? 'ran' }))
  on('session.root', () => (world.isRootUnreadable === true ? { deny: 'unreadable' } : { value: ROOT }))
  mock.env(on, world.environment ?? { HOME })
  on('fs.list', (_, e) => ({ value: listChildren(disk, normalizePath(e.path)) }))
  on('fs.read', (_, e) => {
    const text = disk.get(normalizePath(e.path))
    return text === undefined ? { deny: 'missing' } : { value: text }
  })
  on('fs.stat', (_, e) => {
    const stat = links.get(normalizePath(e.path))
    return stat === undefined ? { deny: 'missing' } : { value: stat }
  })
}

export async function decide($: Engine, call: Call): Promise<Outcome> {
  const answer = await $.tool.call(call)
  return answer.deny === undefined ? 'allow' : 'deny'
}

export function buildRead(path: string): Call {
  return { tool: 'Read', file_path: path }
}

export function buildBash(command: string): Call {
  return { tool: 'Bash', command }
}

export function buildLink(realPath?: string): FsStat {
  return { kind: realPath === undefined ? 'other' : 'file', size: 0, mtimeMs: 0, isLink: true, realPath }
}
