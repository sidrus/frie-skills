import type { On } from 'claude-code'
import { findMissing, normalizeSlashes, writeDenial, type Requirement } from './gate'

const PATTERNS: Requirement = { plugin: 'frie-core', skill: 'engineering-patterns' }
const BUILD_OUTPUT = /\/(obj|build|dist|\.gradle|\.godot)\/|\/bin\/(Debug|Release)\//
const CODE_FILE = /\.(cs|razor|py|java|kt|kts|gradle|ts|tsx|mts|cts|js|jsx|mjs|cjs|go|rs|c|cc|cpp|h|hpp|gd|sql)$/

function listRequirements(file: string): readonly Requirement[] {
  return CODE_FILE.test(file) && !BUILD_OUTPUT.test(file) ? [PATTERNS] : []
}

export function registerEngineeringGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, listRequirements(file))
    if (missing.length === 0) {
      return next(e)
    }
    return { deny: writeDenial('engineering', missing) }
  }).catch(($, e, next) => next(e))
}
