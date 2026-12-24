import type { On } from 'claude-code'
import { findMissing, normalizeSlashes, writeDenial, type Requirement } from './gate'
import { isInServiceProject } from './service-project'

const ENTERPRISE: Requirement = { plugin: 'frie-enterprise', skill: 'standards' }
const ENTERPRISE_TESTING: Requirement = { ...ENTERPRISE, reference: 'enterprise-testing.md' }
const HOSTING: Requirement = { plugin: 'frie-aspnet', skill: 'standards', reference: 'dotnet-hosting.md' }
const BLAZOR: Requirement = { ...HOSTING, reference: 'blazor.md' }
const LAYERING_HINT = 'If the file crosses a data-access, service, endpoint, or mapping boundary, read dotnet-layering.md as well.'
const EXEMPT_PATH = /\/obj\/|\/bin\/(Debug|Release)\/|\.(Build|Target)\.cs$/
const RAZOR_STYLE = /\.razor\.css$/
const RAZOR_FILE = /\.razor(\.cs)?$/
const CSHARP_FILE = /\.(cs|razor)$/
const TEST_PATH = /\/[Tt]ests?\/|\/[^/]*Tests?(\/|\.(cs|razor)$)/

function listRequirements(file: string): readonly Requirement[] {
  if (EXEMPT_PATH.test(file)) {
    return []
  }
  if (RAZOR_STYLE.test(file)) {
    return [BLAZOR]
  }
  if (!CSHARP_FILE.test(file)) {
    return []
  }
  const framework = RAZOR_FILE.test(file) ? [BLAZOR, HOSTING] : [HOSTING]
  return [ENTERPRISE, ...framework, ...(TEST_PATH.test(file) ? [ENTERPRISE_TESTING] : [])]
}

export function registerStandardsGate(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const file = normalizeSlashes(e.file_path)
    const missing = await findMissing($, e, listRequirements(file))
    if (missing.length === 0 || !(await isInServiceProject($, file))) {
      return next(e)
    }
    return { deny: `${writeDenial('ASP.NET standards', missing)} ${LAYERING_HINT}` }
  }).catch(($, e, next) => next(e))
}
