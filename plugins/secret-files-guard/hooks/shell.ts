import {
  ARGUMENT_BUILDER,
  type Invocation,
  type Option,
  type OptionSet,
  parseParameters,
  readGitCommand,
  readInvocation,
  UNKNOWN_TOOL,
} from './shell-arguments'
import {
  DU_OPTIONS,
  GIT_MESSAGE_OPTIONS,
  GITHUB_MESSAGE_OPTIONS,
  GREP_OPTIONS,
  type MessageOptionSet,
  RG_OPTIONS,
  RSYNC_OPTIONS,
  TAR_OPTIONS,
} from './shell-options'
import { parseCommands, type SimpleCommand, type Span, type Word } from './shell-parser'

const PATTERN_OPTIONS = ['e', 'regexp']
const EXCLUDE_OPTIONS = ['exclude', 'exclude-dir']
const GLOB_OPTIONS = ['g', 'glob', 'iglob']
const EXCLUDED_PATHSPEC = /^:(!|\^|\(exclude\))/
const EXISTENCE_FLAG = /^-[edfhLrsx]$/
const STANDARD_INPUT = '-'
const OPTION_TEXT = /^[-!:]/

const GIT_MESSAGE_COMMANDS = ['commit', 'tag', 'merge', 'stash', 'notes']
const GITHUB_MESSAGE_COMMANDS = ['pr', 'issue', 'release']
const PASSIVE_GIT_COMMANDS = [
  ...['add', 'branch', 'checkout', 'commit', 'diff', 'fetch', 'log', 'merge', 'mv', 'push', 'restore', 'rev-parse'],
  ...['rm', 'show', 'stash', 'status', 'switch', 'tag'],
]
const PASSIVE_GITHUB_COMMANDS = [...GITHUB_MESSAGE_COMMANDS, 'run']
const PASSIVE_COMMANDS = [
  ...['[', '[[', '}', 'cat', 'cd', 'cmp', 'cp', 'cut', 'date', 'diff', 'done', 'echo', 'false', 'fi', 'for', 'head', 'ls'],
  ...['mkdir', 'mv', 'printf', 'pwd', 'rm', 'set', 'sleep', 'sort', 'tail', 'tee', 'test', 'touch', 'tr', 'true', 'uniq'],
  'wc',
]
const SEARCH_COMMANDS = ['grep', 'rg']
const PASSIVE_LONG_OPTIONS = new Set([
  ...['--', '--abbrev-ref', '--branch', '--cached', '--force-with-lease', '--format', '--graph', '--json', '--limit'],
  ...['--name-only', '--name-status', '--numstat', '--oneline', '--parents', '--porcelain', '--pretty', '--recursive'],
  ...['--set-upstream', '--shortstat', '--short', '--show-current', '--show-toplevel', '--stat', '--state', '--tags'],
  ...[GIT_MESSAGE_OPTIONS, GITHUB_MESSAGE_OPTIONS]
    .flatMap(({ longFlags, longValued }) => [...longFlags, ...longValued])
    .map(name => `--${name}`),
])
const OPTION_VALUE = /=[\s\S]*$/

const ASSIGNMENT = /^\w+=/
const PLAIN_ASSIGNMENT = /^\w+(=(?!-)\S*)?$/
const PLAIN_VALUE = /^(?!-)\S*$/
const SHELL_SETTING = /^([-+][a-zA-Z]+|pipefail)$/
const VARIABLE_WRITERS = ['.', 'declare', 'eval', 'getopts', 'let', 'local', 'mapfile', 'read', 'readarray', 'source', 'typeset']
const PROGRAM_FOLDER = /(^|\/)\.(git|husky)(\/|$)|\.git(config|attributes)$/

const SHELL_NAME = /(^|\/)((ba|z|da|k|c|tc|a|fi)?sh|eval|source|ssh|busybox)(\.exe)?$/
const VARIABLE_TOOL = /^\$\{?\w+\}?$/
const FILE_RUNNER = /^(\.|chmod|(\.{1,2}|~)?\/.*)$/
const TEXT_WRITERS = ['cat', 'tee']
const PRINTERS = ['echo', 'printf']
const INTERPRETER = /^(python[\d.]*|node)$/
const SCRIPT_TOOL = /^(sed|g?awk)$/
const PATTERN_TOOL = /^([ef]?grep|rg|jq)$/
const PROGRAM_FILE = /\.(py|m?js|ts|lua|md|txt|json|html)$/
const GLOB_PARAMETER = /^(-\w*g$|--(i?glob|include)(=|$))/
const EXPANDING_CALL =
  /\b(\w*glob\w*|system|\w*popen|run|call|check_\w+|get\w*output|exec\w*|spawn\w*|readdir\w*|fnmatch)\s*\(/i
const SCRIPT_EXECUTION = /(^|[;{}\n\d$/])\s*e(\s|$)|[^\w\s][gpimIM\d]*e[gpimIM\d]*\s*($|[;}\n])|\bsystem\s*\(|\|\s*("|getline)/
const WILDCARD = /[*?[]/g

function cutSpans(text: string, spans: readonly Span[]): string {
  const kept: string[] = []
  let position = 0
  for (const { start, end } of [...spans].sort((first, second) => first.start - second.start)) {
    kept.push(text.slice(position, start))
    position = Math.max(position, end)
  }
  return kept.join('') + text.slice(position)
}

function maskSpans(text: string, spans: readonly Span[]): string {
  const pieces: string[] = []
  let position = 0
  for (const { start, end } of [...spans].sort((first, second) => first.start - second.start)) {
    pieces.push(text.slice(position, start), text.slice(start, end).replace(WILDCARD, '_'))
    position = end
  }
  return pieces.join('') + text.slice(position)
}

function isInert({ text, isLiteral, isExpandable }: Word): boolean {
  return isLiteral && (!isExpandable || OPTION_TEXT.test(text))
}

function listLiteralBodies({ heredocs }: SimpleCommand): Span[] {
  return heredocs.filter(({ isLiteral }) => isLiteral).map(({ body }) => body)
}

function listOptionWords(options: readonly Option[]): Word[] {
  return options.flatMap(({ words }) => words)
}

function hasOnlyLiterals(words: readonly Word[]): boolean {
  return words.every(({ isLiteral }) => isLiteral)
}

function isExclusion({ name, value }: Option): boolean {
  return EXCLUDE_OPTIONS.includes(name) || (GLOB_OPTIONS.includes(name) && value?.startsWith('!') === true)
}

function listExclusions(parameters: readonly Word[], set: OptionSet): Word[] {
  const options = hasOnlyLiterals(parameters) ? (parseParameters(parameters, set)?.options ?? []) : []
  return listOptionWords(options.filter(isExclusion))
}

function listArchiveExclusions(parameters: readonly Word[]): Word[] {
  const [bundle, archive] = parameters
  if (bundle === undefined || bundle.text.startsWith('-')) {
    return listExclusions(parameters, TAR_OPTIONS)
  }
  const valued = [...bundle.text].filter(letter => !TAR_OPTIONS.flags.includes(letter)).join('')
  switch (valued) {
    case '':
      return listExclusions(parameters.slice(1), TAR_OPTIONS)
    case 'f':
      return archive?.isExpandable === false ? listExclusions(parameters.slice(2), TAR_OPTIONS) : []
    default:
      return []
  }
}

function listSearchText(parameters: readonly Word[], set: OptionSet): Word[] {
  const parsed = hasOnlyLiterals(parameters) ? parseParameters(parameters, set) : undefined
  const { options, operands } = parsed ?? { options: [], operands: [] }
  const patterns = listOptionWords(options.filter(({ name }) => PATTERN_OPTIONS.includes(name)))
  return [...(patterns.length > 0 ? patterns : operands.slice(0, 1)), ...listOptionWords(options.filter(isExclusion))]
}

function listGitText(parameters: readonly Word[]): Word[] {
  const command = readGitCommand(parameters)
  const exclusions = command.parameters.filter(({ text }) => EXCLUDED_PATHSPEC.test(text))
  return command.name === 'grep' ? [...exclusions, ...listSearchText(command.parameters, GREP_OPTIONS)] : exclusions
}

function listTestedFiles(parameters: readonly Word[]): Word[] {
  return parameters.filter((_, index) => EXISTENCE_FLAG.test(parameters[index - 1]?.text ?? ''))
}

function listInertWords({ tool, parameters }: Invocation): Word[] {
  switch (tool) {
    case 'grep':
    case 'egrep':
    case 'fgrep':
      return listSearchText(parameters, GREP_OPTIONS)
    case 'rg':
      return listSearchText(parameters, RG_OPTIONS)
    case 'tar':
      return listArchiveExclusions(parameters)
    case 'rsync':
      return listExclusions(parameters, RSYNC_OPTIONS)
    case 'du':
      return listExclusions(parameters, DU_OPTIONS)
    case 'git':
      return listGitText(parameters)
    case 'test':
    case '[':
    case '[[':
      return listTestedFiles(parameters)
    default:
      return []
  }
}

function readMessageOptions({ tool, parameters }: Invocation): { set: MessageOptionSet; words: readonly Word[] } | undefined {
  if (tool === 'gh' && GITHUB_MESSAGE_COMMANDS.includes(parameters[0]?.text ?? '')) {
    return { set: GITHUB_MESSAGE_OPTIONS, words: parameters }
  }
  const command = tool === 'git' ? readGitCommand(parameters) : undefined
  return command !== undefined && GIT_MESSAGE_COMMANDS.includes(command.name)
    ? { set: GIT_MESSAGE_OPTIONS, words: command.parameters }
    : undefined
}

function isPlainCat(command: SimpleCommand): boolean {
  return command.words.length === 1 && command.targets.length === 0 && readInvocation(command).tool === 'cat'
}

function listMessageBodies(message: Word, commands: readonly SimpleCommand[]): Span[] {
  return commands
    .filter(command => command.words.some(({ start, end }) => start > message.start && end < message.end))
    .filter(isPlainCat)
    .flatMap(listLiteralBodies)
}

function listMessageText(command: SimpleCommand, commands: readonly SimpleCommand[]): Span[] {
  const message = readMessageOptions(readInvocation(command))
  if (message === undefined) {
    return []
  }
  const { messages, files } = message.set
  const options = parseParameters(message.words, message.set)?.options ?? []
  const words = listOptionWords(options.filter(({ name }) => messages.includes(name)))
  const isFromInput = options.some(({ name, value }) => files.includes(name) && value === STANDARD_INPUT)
  return [
    ...words.filter(isInert),
    ...words.filter(({ isLiteral }) => !isLiteral).flatMap(word => listMessageBodies(word, commands)),
    ...(isFromInput ? listLiteralBodies(command) : []),
  ]
}

function hasPlainAssignments(command: SimpleCommand): boolean {
  const { tool, prefix, parameters } = readInvocation(command)
  const assignments = [...prefix.filter(({ text }) => ASSIGNMENT.test(text)), ...(tool === 'export' ? parameters : [])]
  if (!assignments.every(({ text, isLiteral }) => isLiteral && PLAIN_ASSIGNMENT.test(text))) {
    return false
  }
  switch (tool) {
    case 'for':
      return parameters.every(({ text, isLiteral }) => isLiteral && PLAIN_VALUE.test(text))
    case 'set':
      return parameters.every(({ text }) => SHELL_SETTING.test(text))
    case 'printf':
      return parameters[0]?.text.startsWith('-v') !== true
    default:
      return !VARIABLE_WRITERS.includes(tool)
  }
}

function hasKnownVariables(commands: readonly SimpleCommand[]): boolean {
  const isAnyUsed = commands.some(({ words, targets }) => [...words, ...targets].some(({ hasParameter }) => hasParameter))
  return !isAnyUsed || commands.every(hasPlainAssignments)
}

function isPassiveProgram({ tool, prefix, parameters }: Invocation): boolean {
  const isAssigned = prefix.some(({ text }) => ASSIGNMENT.test(text))
  const isEveryWordLiteral = hasOnlyLiterals(parameters)
  switch (tool) {
    case '':
      return true
    case 'git': {
      const { name, isConfigured } = readGitCommand(parameters)
      const isMessage = GIT_MESSAGE_COMMANDS.includes(name)
      return !isAssigned && !isConfigured && PASSIVE_GIT_COMMANDS.includes(name) && (isEveryWordLiteral || isMessage)
    }
    case 'gh':
      return !isAssigned && PASSIVE_GITHUB_COMMANDS.includes(parameters[0]?.text ?? '')
    case 'grep':
      return isEveryWordLiteral && parseParameters(parameters, GREP_OPTIONS) !== undefined
    case 'rg':
      return isEveryWordLiteral && parseParameters(parameters, RG_OPTIONS) !== undefined
    default:
      return isEveryWordLiteral && PASSIVE_COMMANDS.includes(tool)
  }
}

function hasBuiltArguments({ prefix }: Invocation): boolean {
  return prefix.some(({ text }) => text === ARGUMENT_BUILDER)
}

function hasKnownOptions({ tool, parameters }: Invocation): boolean {
  const options = parameters.map(({ text }) => text).filter(text => text.startsWith('--'))
  return (
    SEARCH_COMMANDS.includes(tool) || options.every(text => PASSIVE_LONG_OPTIONS.has(text.replace(OPTION_VALUE, '')))
  )
}

function isPassive(command: SimpleCommand): boolean {
  const invocation = readInvocation(command)
  return (
    !hasBuiltArguments(invocation) &&
    hasKnownOptions(invocation) &&
    hasPlainAssignments(command) &&
    hasOnlyLiterals(command.targets) &&
    ![...command.words, ...command.targets].some(({ text }) => PROGRAM_FOLDER.test(text)) &&
    command.heredocs.every(({ isLiteral }) => isLiteral) &&
    isPassiveProgram(invocation)
  )
}

function isTextWriter(command: SimpleCommand): boolean {
  return TEXT_WRITERS.includes(readInvocation(command).tool)
}

export function removeInertText(command: string): string {
  const commands = parseCommands(command)
  if (commands === undefined || !hasKnownVariables(commands)) {
    return command
  }
  const written = commands.every(isPassive) ? commands.filter(isTextWriter).flatMap(listLiteralBodies) : []
  const fixed = commands.filter(each => !hasBuiltArguments(readInvocation(each)))
  return cutSpans(command, [
    ...written,
    ...fixed.map(readInvocation).flatMap(listInertWords).filter(isInert),
    ...fixed.flatMap(each => listMessageText(each, commands)),
  ])
}

function runsShell(command: SimpleCommand): boolean {
  const { tool } = readInvocation(command)
  return (
    tool === UNKNOWN_TOOL || VARIABLE_TOOL.test(tool) || command.words.some(({ text }) => SHELL_NAME.test(text))
  )
}

function runsFile(command: SimpleCommand): boolean {
  return FILE_RUNNER.test(readInvocation(command).tool)
}

function isProgramText(command: SimpleCommand): boolean {
  return (
    INTERPRETER.test(readInvocation(command).tool) ||
    (isTextWriter(command) && [...command.words, ...command.targets].some(({ text }) => PROGRAM_FILE.test(text)))
  )
}

function listUnexpandedWords({ parameters }: Invocation): Word[] {
  return parameters.filter(
    ({ text }, index) => !GLOB_PARAMETER.test(text) && !GLOB_PARAMETER.test(parameters[index - 1]?.text ?? ''),
  )
}

function listExpandingText({ tool, parameters }: Invocation): string[] {
  const texts = parameters.map(({ text }) => text)
  if (SCRIPT_TOOL.test(tool)) {
    return texts.filter(text => SCRIPT_EXECUTION.test(text))
  }
  return INTERPRETER.test(tool) ? texts.filter(text => EXPANDING_CALL.test(text)) : []
}

export function listGlobText(command: string): string[] {
  const commands = parseCommands(command)
  if (commands === undefined || commands.some(runsShell)) {
    return [command]
  }
  const isPrintedOnly = hasKnownVariables(commands) && commands.every(isPassive)
  const invocations = commands.map(readInvocation)
  const textTools = invocations.filter(
    ({ tool }) =>
      [PATTERN_TOOL, SCRIPT_TOOL, INTERPRETER].some(pattern => pattern.test(tool)) ||
      (isPrintedOnly && PRINTERS.includes(tool)),
  )
  const masked = textTools.flatMap(listUnexpandedWords).flatMap(({ quotedSpans }) => quotedSpans)
  const bodies = commands.some(runsFile) ? [] : commands.filter(isProgramText).flatMap(listLiteralBodies)
  const programs = bodies.map(({ start, end }) => command.slice(start, end)).filter(text => EXPANDING_CALL.test(text))
  return [cutSpans(maskSpans(command, masked), bodies), ...programs, ...invocations.flatMap(listExpandingText)]
}
