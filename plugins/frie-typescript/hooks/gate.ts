import type { Hook, SessionMessage } from 'claude-code'

export type Engine = Parameters<Hook<'tool.call'>>[0]
export type Requirement = { readonly plugin: string; readonly skill: string; readonly reference?: string }
type FileEdit = { readonly file_path: string; readonly agentId?: string }
type ToolUse = SessionMessage['toolUses'][number]
type Loaded = { readonly skills: readonly string[]; readonly files: readonly string[] }
type ReadRange = { readonly startLine: number; readonly numLines: number; readonly totalLines: number }

export const TESTING: Requirement = { plugin: 'frie-core', skill: 'engineering-patterns', reference: 'testing.md' }

const EXEMPT_PATH =
  /^([a-z]:)?(\/private)?\/tmp\/|\/scratchpad\/|\/appdata\/local\/temp\/|\/(node_modules|\.venv|venv|site-packages)\/|\/\.claude-plugin\/types\//i
const SLASH_COMMAND = /<command-name>\/([\w:-]+)<\/command-name>/g
const SHARED_SKILL_NAME = 'standards'
const GAME_PROJECT_FILE = 'project.godot'

export function normalizeSlashes(path: string): string {
  return path.replaceAll('\\', '/')
}

export function listAncestorFolders(file: string): string[] {
  const segments = file.split('/')
  return segments
    .slice(1, -1)
    .map((_, index) => segments.slice(0, segments.length - 1 - index).join('/'))
    .filter(folder => folder !== '')
}

export async function isInGameProject($: Engine, file: string): Promise<boolean> {
  for (const folder of listAncestorFolders(file)) {
    if (await $.fs.exists(`${folder}/${GAME_PROJECT_FILE}`)) {
      return true
    }
  }
  return false
}

function hasReadRange(result: unknown): result is { readonly file: ReadRange } {
  const file = typeof result === 'object' && result !== null && 'file' in result ? result.file : undefined
  return typeof file === 'object' && file !== null && 'startLine' in file && 'numLines' in file && 'totalLines' in file
}

function isFullRead({ input, result }: ToolUse): boolean {
  if (hasReadRange(result)) {
    return result.file.startLine <= 1 && result.file.numLines >= result.file.totalLines
  }
  return input.offset === undefined && input.limit === undefined
}

function listLoaded(transcript: readonly SessionMessage[]): Loaded {
  const uses = transcript.flatMap(message => message.toolUses).filter(use => use.isError === undefined)
  const typed = transcript
    .filter(message => message.role === 'user')
    .flatMap(message => [...message.text.matchAll(SLASH_COMMAND)].map(match => match[1]))
  const invoked = uses.filter(use => use.tool === 'Skill').map(use => use.input.skill)
  const read = uses.filter(use => use.tool === 'Read' && isFullRead(use)).map(use => use.input.file_path)
  return {
    skills: [...typed, ...invoked].filter(skill => typeof skill === 'string'),
    files: read.filter(path => typeof path === 'string').map(normalizeSlashes),
  }
}

function isLoaded({ plugin, skill, reference }: Requirement, loaded: Loaded): boolean {
  if (reference !== undefined) {
    return loaded.files.some(file => file.endsWith(`/${skill}/references/${reference}`))
  }
  const names = skill === SHARED_SKILL_NAME ? [`${plugin}:${skill}`] : [`${plugin}:${skill}`, skill]
  const skillFile = new RegExp(`/${plugin}/([^/]+/)?skills/${skill}/SKILL\\.md$`)
  return names.some(name => loaded.skills.includes(name)) || loaded.files.some(file => skillFile.test(file))
}

function describeRequirement({ plugin, skill, reference }: Requirement, root: string): string {
  if (reference === undefined) {
    return `the ${plugin}:${skill} skill`
  }
  const path = `skills/${skill}/references/${reference}`
  return root.includes(plugin) ? `${root}/${path}` : `${path} in the ${plugin} plugin`
}

export async function findMissing($: Engine, edit: FileEdit, required: readonly Requirement[]): Promise<string[]> {
  if (required.length === 0 || EXEMPT_PATH.test(normalizeSlashes(edit.file_path))) {
    return []
  }
  const transcript = await $.session.messages({ agentId: edit.agentId })
  if (!Array.isArray(transcript)) {
    return []
  }
  const loaded = listLoaded(transcript)
  const root = normalizeSlashes($.plugin.root)
  return required.filter(requirement => !isLoaded(requirement, loaded)).map(requirement => describeRequirement(requirement, root))
}

export function writeDenial(gate: string, missing: readonly string[]): string {
  return `BLOCKED by the ${gate} gate. Brandon requires the standards for what you touch to be loaded BEFORE the first edit, not as a check afterward. Not loaded in full yet in this context window: ${missing.join(', ')}. Invoke a skill with the Skill tool, read a reference with the Read tool and no offset or limit, then repeat this edit. Loading them is the entire point, so do not route around this by writing the file through Bash.`
}
