import type { On } from 'claude-code'
import { findMissing, isInGameProject, normalizeSlashes, writeDenial, type Requirement } from './gate'

const GAME_STANDARDS: Requirement = { plugin: 'frie-gamedev', skill: 'standards' }
const BUILD_OUTPUT = /\/(\.godot|obj)\/|\/bin\/(Debug|Release)\//
const SCRIPT_FILE = /\.(cs|gd)$/

function listRequirements(file: string): readonly Requirement[] {
  return SCRIPT_FILE.test(file) && !BUILD_OUTPUT.test(file) ? [GAME_STANDARDS] : []
}

export function registerStandardsGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, listRequirements(file))
    if (missing.length === 0 || !(await isInGameProject($, file))) {
      return next(e)
    }
    return { deny: writeDenial('game standards', missing) }
  }).catch(($, e, next) => next(e))
}
