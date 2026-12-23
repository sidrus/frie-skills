import { exec } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const PLUGINS = 'plugins'
const MARKETPLACE = '.claude-plugin/marketplace.json'
const SHARED_HOOK = 'hooks/gate.ts'
const SHARED_HOOK_OWNER = join(PLUGINS, 'frie-core', SHARED_HOOK)
const LINE_ENDING = /\r\n/g

const run = promisify(exec)

function readText(path) {
  return readFileSync(path, 'utf8').replace(LINE_ENDING, '\n')
}

function readManifest(folder) {
  return JSON.parse(readText(join(folder, '.claude-plugin/plugin.json')))
}

function listPluginFolders() {
  return readdirSync(PLUGINS, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => join(PLUGINS, entry.name))
}

function listMarketplaceProblems(folders) {
  const listed = new Map(JSON.parse(readText(MARKETPLACE)).plugins.map(plugin => [plugin.name, plugin.description]))
  return folders.map(readManifest).flatMap(({ name, description }) => {
    if (!listed.has(name)) {
      return [`${name} is missing from ${MARKETPLACE}`]
    }
    return listed.get(name) === description ? [] : [`${name} has a different description in ${MARKETPLACE} and in its plugin.json`]
  })
}

function listSharedHookProblems(folders) {
  const expected = readText(SHARED_HOOK_OWNER)
  return folders
    .map(folder => join(folder, SHARED_HOOK))
    .filter(path => existsSync(path) && readText(path) !== expected)
    .map(path => `${path} differs from ${SHARED_HOOK_OWNER}`)
}

async function listCommandProblems(command, folder) {
  try {
    await run(`claude plugin ${command} "${folder}"`)
    return []
  } catch (error) {
    return [`claude plugin ${command} ${folder} failed\n${error.stdout ?? ''}${error.stderr ?? error.message}`]
  }
}

function listCommands(folder) {
  return existsSync(join(folder, 'tests')) ? ['validate', 'test'] : ['validate']
}

const folders = listPluginFolders()
const checks = [
  listCommandProblems('validate', '.'),
  ...folders.flatMap(folder => listCommands(folder).map(command => listCommandProblems(command, folder))),
]
const problems = [...listMarketplaceProblems(folders), ...listSharedHookProblems(folders), ...(await Promise.all(checks)).flat()]

for (const problem of problems) {
  console.error(problem)
}

if (problems.length === 0) {
  console.log(`${checks.length} checks passed over ${folders.length} plugins`)
}

process.exitCode = problems.length === 0 ? 0 : 1
