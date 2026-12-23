import type { On } from 'claude-code'
import { findMissing, normalizeSlashes, TESTING, writeDenial, type Requirement } from './gate'

const TYPESCRIPT: Requirement = { plugin: 'frie-typescript', skill: 'standards', reference: 'typescript.md' }
const TYPESCRIPT_TESTING: Requirement = { ...TYPESCRIPT, reference: 'typescript-testing.md' }
const REACT: Requirement = { ...TYPESCRIPT, reference: 'react.md' }
const BUILD_OUTPUT = /\/(dist|build|coverage)\//
const TYPESCRIPT_FILE = /\.[cm]?tsx?$/
const TEST_PATH = /\/(tests?|__tests__)\/|\.(test|spec)\.[cm]?tsx?$/

function listRequirements(file: string): readonly Requirement[] {
  if (BUILD_OUTPUT.test(file) || !TYPESCRIPT_FILE.test(file)) {
    return []
  }
  const language = file.endsWith('.tsx') ? [TYPESCRIPT, REACT] : [TYPESCRIPT]
  return TEST_PATH.test(file) ? [...language, TYPESCRIPT_TESTING, TESTING] : language
}

export function registerStandardsGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, listRequirements(file))
    if (missing.length === 0) {
      return next(e)
    }
    return { deny: writeDenial('TypeScript standards', missing) }
  }).catch(($, e, next) => next(e))
}
