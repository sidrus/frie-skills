import type { On } from 'claude-code'
import { findMissing, listAncestorFolders, normalizeSlashes, writeDenial, type Engine, type Requirement } from './gate'

type NeoVersion = { readonly major: number; readonly minor: number }

const GAME_STANDARDS: Requirement = { plugin: 'frie-gamedev', skill: 'standards' }
const NEOFORGE: Requirement = { plugin: 'frie-neoforge', skill: 'standards', reference: 'neoforge.md' }
const NEOFORGE_21_1: Requirement = { ...NEOFORGE, reference: 'neoforge-21.1.md' }
const NEOFORGE_21_4: Requirement = { ...NEOFORGE, reference: 'neoforge-21.4.md' }
const BUILD_OUTPUT = /\/(build|runs?|\.gradle)\//
const MOD_FILE = /\.(java|json|toml|gradle|kts)$/
const NEO_VERSION = /^\s*neo_version\s*=\s*(\d+)\.(\d+)/m

function parseNeoVersion(properties: string): NeoVersion | undefined {
  const match = NEO_VERSION.exec(properties)
  return match === null ? undefined : { major: Number(match[1]), minor: Number(match[2]) }
}

async function findNeoVersion($: Engine, file: string): Promise<NeoVersion | undefined> {
  for (const folder of listAncestorFolders(file)) {
    const path = `${folder}/gradle.properties`
    const version = (await $.fs.exists(path)) ? parseNeoVersion(await $.fs.read(path)) : undefined
    if (version !== undefined) {
      return version
    }
  }
  return undefined
}

function listVersionReferences({ major, minor }: NeoVersion): readonly Requirement[] {
  if (major === 21 && minor <= 1) {
    return [NEOFORGE_21_1]
  }
  return major > 21 || (major === 21 && minor >= 4) ? [NEOFORGE_21_4] : []
}

async function findRequirements($: Engine, file: string): Promise<readonly Requirement[]> {
  const version = MOD_FILE.test(file) && !BUILD_OUTPUT.test(file) ? await findNeoVersion($, file) : undefined
  return version === undefined ? [] : [GAME_STANDARDS, NEOFORGE, ...listVersionReferences(version)]
}

export function registerStandardsGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, await findRequirements($, file))
    if (missing.length === 0) {
      return next(e)
    }
    return { deny: writeDenial('NeoForge standards', missing) }
  }).catch(($, e, next) => next(e))
}
