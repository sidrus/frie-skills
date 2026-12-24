import type { On } from 'claude-code'
import { findMissing, normalizeSlashes, TESTING, writeDenial, type Requirement } from './gate'

const PYTHON: Requirement = { plugin: 'frie-python', skill: 'standards', reference: 'python.md' }
const PYTHON_TESTING: Requirement = { ...PYTHON, reference: 'python-testing.md' }
const TEST_PATH = /\/[Tt]ests?\/|\/test_[^/]*\.py$|\/[^/]*_test\.py$|\/conftest\.py$/

function listRequirements(file: string): readonly Requirement[] {
  if (!file.endsWith('.py')) {
    return []
  }
  return TEST_PATH.test(file) ? [PYTHON, PYTHON_TESTING, TESTING] : [PYTHON]
}

export function registerStandardsGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, listRequirements(file))
    if (missing.length === 0) {
      return next(e)
    }
    return { deny: writeDenial('Python standards', missing) }
  }).catch(($, e, next) => next(e))
}
