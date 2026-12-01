import type { Hook, On } from 'claude-code'
import { loadSecretValues, revealsSecretValue } from './fingerprint'
import { isSecretPath, listFilePaths, reachesSecret } from './policy'

type Engine = Parameters<Hook<'tool.call'>>[0]

const DENY_REASON =
  'secret-files-guard blocked this call because it can reach a secrets file (.env, *.local.json, credential stores, private keys) by path, glob, or symlink. Name the exact files you need instead, such as appsettings.json or .env.example. A test such as [ -f .env ] is allowed.'
const FAILURE_REASON =
  'secret-files-guard could not check this call, so it blocked it, and the call may already have run. Retry once, and tell the user if it fails again.'
const OUTPUT_DENY_REASON =
  'secret-files-guard withheld this output because it contains a value from a secrets file. The call did run. Rerun it so the output leaves out secrets files, and do not try to read the value another way.'

async function landsOnSecret($: Engine, path: string): Promise<boolean> {
  const stat = await $.fs.stat(path, { resolve: true }).catch(() => undefined)
  if (stat === undefined) {
    return false
  }
  return stat.realPath === undefined || isSecretPath(stat.realPath)
}

export function register(on: On) {
  on('tool.call', async ($, e, next) => {
    if (reachesSecret(e)) {
      return { deny: DENY_REASON }
    }
    for (const path of listFilePaths(e)) {
      if (await landsOnSecret($, path)) {
        return { deny: DENY_REASON }
      }
    }
    const answer = await next(e)
    const values = await loadSecretValues($)
    return revealsSecretValue(answer, values) ? { deny: OUTPUT_DENY_REASON } : answer
  }).catch(() => ({ deny: FAILURE_REASON }))
}
