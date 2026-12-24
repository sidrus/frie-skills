import { listGlobText, removeInertText } from './shell'

export type ToolInput = { readonly tool: string; readonly [field: string]: unknown }

const SECRET_NAMES = new RegExp(
  [
    String.raw`(?<![a-z])local\.json`,
    String.raw`appsettings[^\s"']*[*?]`,
    String.raw`(?<![\w.-])\.env(?!\.(ctmpl|example|sample|template|dist|defaults)\b)(?![\w(-])`,
    String.raw`(?<=[\w-])(?<!process|import\.meta|\bself|\bthis)\.env(?![\w.(-])`,
    String.raw`(?<![\w.-])(\.envrc|\.npmrc|\.pypirc|\.netrc|_netrc|\.git-credentials|\.pgpass|\.my\.cnf|\.vault-token)(?![\w.-])`,
    String.raw`(?<![\w-])id_(rsa|dsa|ecdsa|ed25519)(?![\w.-]*\.pub(?![\w.-]))`,
    String.raw`\.(pem|p12|pfx|jks)(?![\w.-])`,
    String.raw`(?<!java\.security)\.keystore(?![\w.-])`,
    String.raw`terraform\.tfstate`,
    String.raw`secret[^/\\\s"']*\.(json|ya?ml|toml|properties|ini)(?![\w.-])`,
    String.raw`microsoft[/\\]usersecrets`,
    String.raw`user-secrets\b[^;&|\n]*\slist\b`,
    String.raw`\.aws[/\\]credentials`,
    String.raw`\.kube[/\\]config(?![\w.-])`,
    String.raw`\.docker[/\\]config\.json`,
    String.raw`\.claude[/\\]\.credentials\.json`,
    String.raw`gcloud[/\\](application_default_credentials\.json|credentials\.db|access_tokens\.db|legacy_credentials)`,
    String.raw`\.azure[/\\](msal_token_cache|accessTokens|service_principal_entries)`,
    String.raw`(gh|GitHub CLI)[/\\]hosts\.yml`,
    String.raw`[/\\]proc[/\\]\S+[/\\]environ\b`,
  ].join('|'),
  'i',
)
const KEY_FILE = /\.key$/i
const SAMPLE_SECRET_FILES = [
  '.env',
  '.env.local',
  '.envrc',
  '.npmrc',
  '.pypirc',
  '.netrc',
  '.git-credentials',
  '.pgpass',
  '.my.cnf',
  '.vault-token',
  'id_rsa',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
  'x.pem',
  'x.p12',
  'x.pfx',
  'x.jks',
  'x.keystore',
  'x.key',
  'terraform.tfstate',
]
const ORDINARY_FILE = 'readme.md'

const PATH_FIELD = /path|file|dir|uri/i
const RIDER_PREFIX = 'mcp__rider__'
const PATCH_HEADER = /^(\*\*\* (Add|Update|Delete) File:|\*\*\* Move to:|--- |\+\+\+ )/
const POWERSHELL_SYNTAX = /[\\`\u2018-\u201e]|<#|(^|\s)@["'\w]/
const SINGLE_EXCLUSION = /^![^\s,]*$/

const QUOTING = /["'\\]/g
const EXTGLOB = /([@?*+!])\(([^()]*)\)/g
const WHITESPACE = /\s+/
const BRACE_GROUP = /\{([^{}]*,[^{}]*)\}/
const MAX_EXPANSIONS = 256
const TOKEN_SEPARATOR = /[\s;|&<>()=,`]+/
const DOT_GLOB_SWITCH = /\bdotglob\b|\bGLOBIGNORE=/
const GLOB_CHARACTER = /[*?[]/
const EVERY_NAME = /^\*+(\.\*)?$/
const POSIX_CLASS_BRACKET = /\[[!^]?[^\]]*\[:\w+:\][^\]]*\]/g
const CARET_NEGATION = /\[\^/g
const GLOB_LITERAL = /[.+^$(){}|]/g

function selectStrings(values: unknown[]): string[] {
  return values.filter((value): value is string => typeof value === 'string')
}

export function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value]
  }
  if (typeof value !== 'object' || value === null) {
    return []
  }
  return Object.values(value).flatMap(collectStrings)
}

function normalizeSeparators(path: string): string {
  return path.replaceAll('\\', '/')
}

function listPatchHeaders(call: ToolInput): string[] {
  const [patch = ''] = selectStrings([call.input, call.patch])
  return patch.split('\n').filter(line => PATCH_HEADER.test(line))
}

function listPatternFields(call: ToolInput): string[] {
  switch (call.tool) {
    case 'Grep':
      return selectStrings([call.glob]).filter(glob => !SINGLE_EXCLUSION.test(glob))
    case 'Glob':
      return selectStrings([call.pattern])
    case `${RIDER_PREFIX}apply_patch`:
      return listPatchHeaders(call)
    case `${RIDER_PREFIX}search_file`:
      return selectStrings([call.q])
    default:
      return []
  }
}

function removePowerShellText(command: string): string {
  return normalizeSeparators(POWERSHELL_SYNTAX.test(command) ? command : removeInertText(command))
}

function listCommands(call: ToolInput): string[] {
  return selectStrings([call.command]).map(call.tool === 'PowerShell' ? removePowerShellText : removeInertText)
}

function listGlobbedCommands(call: ToolInput): string[] {
  const commands = listCommands(call)
  return call.tool === 'PowerShell' ? commands : commands.flatMap(listGlobText)
}

function rewriteExtglobChoice(operator: string, choices: string): string {
  const alternatives = choices.split('|')
  switch (operator) {
    case '!':
      return '*'
    case '?':
    case '*':
      return `{,${alternatives.join(',')}}`
    case '@':
    case '+':
      return alternatives.length > 1 ? `{${alternatives.join(',')}}` : choices
    default:
      throw new Error(`Unhandled extglob operator ${operator}`)
  }
}

function rewriteExtglobs(text: string): string {
  return text.replace(EXTGLOB, (_, operator: string, choices: string) => rewriteExtglobChoice(operator, choices))
}

function expandBraces(text: string): string[] {
  const expanded = [text]
  for (const variant of expanded) {
    if (expanded.length >= MAX_EXPANSIONS) {
      break
    }
    const group = BRACE_GROUP.exec(variant)
    const choices = group?.[1]
    if (group !== null && choices !== undefined) {
      const head = variant.slice(0, group.index)
      const tail = variant.slice(group.index + group[0].length)
      expanded.push(...choices.split(',').map(choice => head + choice + tail))
    }
  }
  return expanded
}

function expandShellSpellings(text: string): string[] {
  const plain = rewriteExtglobs(text.replace(QUOTING, ''))
  const bracedWords = plain.split(WHITESPACE).filter(word => BRACE_GROUP.test(word))
  return [plain, ...bracedWords.flatMap(expandBraces)]
}

function buildGlobPattern(glob: string): RegExp | undefined {
  const source = glob
    .replace(POSIX_CLASS_BRACKET, '?')
    .replace(CARET_NEGATION, '[!')
    .replace(GLOB_LITERAL, '\\$&')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\[!/g, '[^')
  try {
    return new RegExp(`^${source}$`, 'i')
  } catch {
    return undefined
  }
}

function isRiskyGlob(token: string): boolean {
  const base = token.split('/').pop() ?? ''
  const pattern = GLOB_CHARACTER.test(base) ? buildGlobPattern(base) : undefined
  if (pattern === undefined) {
    return false
  }
  const canMatchLeadingDot = base.startsWith('.') || (GLOB_CHARACTER.test(base.charAt(0)) && !EVERY_NAME.test(base))
  const isBroad = pattern.test(ORDINARY_FILE)
  return SAMPLE_SECRET_FILES.some(name => pattern.test(name) && (name.startsWith('.') ? canMatchLeadingDot : !isBroad))
}

function hasRiskyGlob(text: string): boolean {
  const isDotGlobOn = DOT_GLOB_SWITCH.test(text) && GLOB_CHARACTER.test(text)
  return isDotGlobOn || text.split(TOKEN_SEPARATOR).some(isRiskyGlob)
}

export function listFilePaths(call: ToolInput): string[] {
  return Object.entries(call)
    .filter(([field]) => PATH_FIELD.test(field))
    .flatMap(([, value]) => collectStrings(value))
}

export function isSecretPath(path: string): boolean {
  return SECRET_NAMES.test(path) || KEY_FILE.test(path)
}

export function reachesSecret(call: ToolInput): boolean {
  const paths = [...listFilePaths(call), ...listPatternFields(call)].map(normalizeSeparators)
  const targets = [...paths, ...listCommands(call)]
  const globbedTargets = [...paths, ...listGlobbedCommands(call)]
  return (
    paths.some(path => KEY_FILE.test(path)) ||
    globbedTargets.flatMap(expandShellSpellings).some(hasRiskyGlob) ||
    [...targets, ...targets.flatMap(expandShellSpellings)].some(target => SECRET_NAMES.test(target))
  )
}
