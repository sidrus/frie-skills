import type { On } from 'claude-code'
import { findMissing, normalizeSlashes, TESTING, writeDenial, type Requirement } from './gate'

const CSHARP_FILE = /\.(cs|razor)$/
const BUILD_OUTPUT = /\/obj\/|\/bin\/(Debug|Release)\//
const TEST_PATH = /\/[Tt]ests?\/|\/[^/]*Tests?(\/|\.(cs|razor)$)/

function buildReference(reference: string): Requirement {
  return { plugin: 'frie-dotnet', skill: 'standards', reference }
}

const SOURCE_REFERENCES = [buildReference('csharp.md'), buildReference('formatting.md')]
const TEST_REFERENCES = [...SOURCE_REFERENCES, buildReference('csharp-testing.md'), TESTING]

function listRequirements(file: string): readonly Requirement[] {
  if (!CSHARP_FILE.test(file) || BUILD_OUTPUT.test(file)) {
    return []
  }
  return TEST_PATH.test(file) ? TEST_REFERENCES : SOURCE_REFERENCES
}

export function registerStandardsGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, listRequirements(file))
    if (missing.length === 0) {
      return next(e)
    }
    return { deny: writeDenial('C# standards', missing) }
  }).catch(($, e, next) => next(e))
}
