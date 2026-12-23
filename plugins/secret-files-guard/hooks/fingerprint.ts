import type { Hook, ToolCallResult } from 'claude-code'
import { collectStrings, isSecretPath } from './policy'

type Engine = Parameters<Hook<'tool.call'>>[0]
type ScannedFile = { readonly path: string; readonly isSecret: boolean }

const NAME_STEM = /^\.?[^.]+/
const LINE_BREAK = /\r?\n/
const ASSIGNMENT = /^\s*(?:export\s+)?["']?[\w.-]+["']?\s*[=:]\s*(.*)$/
const TRAILING_COMMA = /,$/
const SURROUNDING_QUOTE = /^["']|["']$/g
const PROJECT_DEPTH = 4
const SKIPPED_FOLDERS = new Set(['.git', 'node_modules', 'bin', 'obj', 'dist', 'build', 'target', '.venv', 'venv'])
const HOME_FOLDERS: readonly (readonly [string, number])[] = [
  ['', 1],
  ['.ssh', 1],
  ['.aws', 1],
  ['.kube', 1],
  ['.docker', 1],
  ['.claude', 1],
  ['.azure', 1],
  ['.config/gcloud', 1],
  ['.config/gh', 1],
  ['.microsoft/usersecrets', 2],
  ['AppData/Roaming/gcloud', 1],
  ['AppData/Roaming/GitHub CLI', 1],
  ['AppData/Roaming/Microsoft/UserSecrets', 2],
]
const MIN_SECRET_LENGTH = 8
const LETTER = /[A-Za-z]/
const DIGIT = /\d/

const URL_ORIGIN = /^\w+:\/\/[\w.-]+(:\d+)?\/?$/
const HOST_AND_PORT = /^[\w.-]+[:,]\d{1,5}$/

function isNetworkAddress(value: string): boolean {
  return URL_ORIGIN.test(value) || HOST_AND_PORT.test(value)
}

function isDistinctive(value: string): boolean {
  return value.length >= MIN_SECRET_LENGTH && LETTER.test(value) && DIGIT.test(value) && !isNetworkAddress(value)
}

function readLineValue(line: string): string {
  const assigned = ASSIGNMENT.exec(line)?.[1] ?? line
  return assigned.trim().replace(TRAILING_COMMA, '').replace(SURROUNDING_QUOTE, '')
}

function listValueParts(value: string): string[] {
  const parts = value.split(';').map(part => part.slice(part.indexOf('=') + 1).trim())
  return [value, ...parts]
}

function parseJsonStrings(text: string): string[] | undefined {
  try {
    const document: unknown = JSON.parse(text)
    return typeof document === 'object' && document !== null ? collectStrings(document) : undefined
  } catch {
    return undefined
  }
}

function listSecretValues(text: string): string[] {
  const values = parseJsonStrings(text) ?? text.split(LINE_BREAK).map(readLineValue)
  return values.flatMap(listValueParts).filter(isDistinctive)
}

function readStem(name: string): string {
  return NAME_STEM.exec(name)?.[0] ?? name
}

async function listSecretFilesAndSiblings($: Engine, folder: string, depth: number): Promise<ScannedFile[]> {
  const entries = await $.fs.list(folder).catch(() => [])
  const names = entries.filter(entry => entry.kind === 'file').map(entry => entry.name)
  const secretNames = new Set(names.filter(name => isSecretPath(`${folder}/${name}`)))
  const secretStems = new Set([...secretNames].map(readStem))
  const files = names
    .filter(name => secretStems.has(readStem(name)))
    .map(name => ({ path: `${folder}/${name}`, isSecret: secretNames.has(name) }))
  const folders = entries
    .filter(entry => depth > 1 && entry.kind === 'dir' && !SKIPPED_FOLDERS.has(entry.name))
    .map(entry => `${folder}/${entry.name}`)
  const nested = await Promise.all(folders.map(child => listSecretFilesAndSiblings($, child, depth - 1)))
  return [...files, ...nested.flat()]
}

async function listHomeSecretFilesAndSiblings($: Engine): Promise<ScannedFile[]> {
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
  if (home === undefined) {
    return []
  }
  const found = await Promise.all(
    HOME_FOLDERS.map(([folder, depth]) =>
      listSecretFilesAndSiblings($, folder === '' ? home : `${home}/${folder}`, depth),
    ),
  )
  return found.flat()
}

async function readValues($: Engine, files: readonly ScannedFile[]): Promise<string[]> {
  const texts = await Promise.all(files.map(file => $.fs.read(file.path).catch(() => '')))
  return texts.flatMap(text => (typeof text === 'string' ? listSecretValues(text) : []))
}

export async function loadSecretValues($: Engine): Promise<string[]> {
  const [project, home] = await Promise.all([
    listSecretFilesAndSiblings($, await $.session.root(), PROJECT_DEPTH),
    listHomeSecretFilesAndSiblings($),
  ])
  const files = [...project, ...home]
  const secretValues = await readValues($, files.filter(file => file.isSecret))
  const siblingValues = new Set(await readValues($, files.filter(file => !file.isSecret)))
  return secretValues.filter(value => !siblingValues.has(value))
}

export function revealsSecretValue(answer: ToolCallResult, values: readonly string[]): boolean {
  const result = typeof answer.result === 'string' ? answer.result : JSON.stringify(answer.result)
  const output = `${answer.text ?? ''}\n${result ?? ''}`
  return values.some(value => output.includes(value))
}
