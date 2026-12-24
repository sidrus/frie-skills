import type { On } from 'claude-code'
import { findMissing, normalizeSlashes, TESTING, writeDenial, type Requirement } from './gate'

const JAVA: Requirement = { plugin: 'frie-java', skill: 'standards', reference: 'java.md' }
const JAVA_TESTING: Requirement = { ...JAVA, reference: 'java-testing.md' }
const BUILD_OUTPUT = /\/(build|\.gradle)\//
const BUILD_FILE = /\/(build|settings)\.gradle(\.kts)?$/
const TEST_SOURCE_SET = /\/src\/[A-Za-z]*[Tt]est[A-Za-z]*\//

function listRequirements(file: string): readonly Requirement[] {
  if (BUILD_OUTPUT.test(file)) {
    return []
  }
  if (BUILD_FILE.test(file)) {
    return [JAVA]
  }
  if (!file.endsWith('.java')) {
    return []
  }
  return TEST_SOURCE_SET.test(file) ? [JAVA, JAVA_TESTING, TESTING] : [JAVA]
}

export function registerStandardsGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, listRequirements(file))
    if (missing.length === 0) {
      return next(e)
    }
    return { deny: writeDenial('Java standards', missing) }
  }).catch(($, e, next) => next(e))
}
