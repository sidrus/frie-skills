import type { SimpleCommand, Word } from './shell-parser'

export type Invocation = {
  readonly tool: string
  readonly prefix: readonly Word[]
  readonly parameters: readonly Word[]
}
export type OptionSet = {
  readonly flags: string
  readonly valued: string
  readonly longFlags: readonly string[]
  readonly longValued: readonly string[]
}
export type Option = { readonly name: string; readonly value: string | undefined; readonly words: readonly Word[] }
export type ParsedParameters = { readonly options: readonly Option[]; readonly operands: readonly Word[] }
export type GitCommand = {
  readonly name: string
  readonly parameters: readonly Word[]
  readonly isConfigured: boolean
}

type OptionName = { readonly name: string; readonly value: string | undefined; readonly isValued: boolean }

export const UNKNOWN_TOOL = '?'
export const ARGUMENT_BUILDER = 'xargs'

const PREFIX_WORD = /^(\w+=[\s\S]*|then|do|else|elif|if|while|until|!|\{)$/
const WRAPPERS: ReadonlyMap<string, OptionSet> = new Map([
  ['time', { flags: 'p', valued: '', longFlags: [], longValued: [] }],
  ['sudo', { flags: 'EHnSbki', valued: 'ughpCT', longFlags: [], longValued: [] }],
  [ARGUMENT_BUILDER, { flags: '0rtpx', valued: 'IadELnPs', longFlags: ['null', 'no-run-if-empty'], longValued: [] }],
  ['uv run', { flags: 'q', valued: 'p', longFlags: ['quiet', 'no-sync', 'frozen'], longValued: ['project', 'with', 'python', 'directory'] }],
])
const PYTHON_RUNNER = ['uv', 'run']
const SYSTEM_FOLDER = /^\/(usr\/(local\/)?)?bin\//
const EXECUTABLE_SUFFIX = /\.exe$/
const LONG_OPTION = /^--([\w-]+)(?:=([\s\S]*))?$/
const EXCLUDING_VALUE = /^![^{]*$/
const END_OF_OPTIONS = '--'
const GIT_DIRECTORY = '-C'
const GIT_SETTING = '-c'
const GIT_PAGER_FLAGS = ['--no-pager', '-P']

function readLongOption(text: string, set: OptionSet): OptionName | undefined {
  const [, name = '', value] = LONG_OPTION.exec(text) ?? []
  const isValued = set.longValued.includes(name)
  return isValued || set.longFlags.includes(name) ? { name, value, isValued } : undefined
}

function readShortOptions(text: string, set: OptionSet): OptionName | undefined {
  const letters = text.slice(1)
  const index = [...letters].findIndex(letter => !set.flags.includes(letter))
  if (index === -1) {
    return { name: '', value: undefined, isValued: false }
  }
  const name = letters.charAt(index)
  const value = letters.slice(index + 1)
  return set.valued.includes(name) ? { name, value: value === '' ? undefined : value, isValued: true } : undefined
}

function isOption({ text }: Word): boolean {
  return text.startsWith('-') && text !== '-'
}

function canSplit({ text, isExpandable }: Word): boolean {
  return isExpandable && !EXCLUDING_VALUE.test(text)
}

function readOption(words: readonly Word[], set: OptionSet): Option | undefined {
  const [word, next] = words
  if (word === undefined) {
    return undefined
  }
  const isLong = word.text.startsWith('--')
  const option = isLong ? readLongOption(word.text, set) : readShortOptions(word.text, set)
  if (option === undefined || (!isLong && word.isExpandable && word.text.includes('{'))) {
    return undefined
  }
  if (!option.isValued || option.value !== undefined) {
    return { name: option.name, value: option.value, words: [word] }
  }
  return next === undefined || canSplit(next) ? undefined : { name: option.name, value: next.text, words: [word, next] }
}

function findWrapped(words: readonly Word[], set: OptionSet): readonly Word[] | undefined {
  let rest = words
  for (let [word] = rest; word !== undefined && isOption(word); [word] = rest) {
    if (word.text === END_OF_OPTIONS) {
      return rest.slice(1)
    }
    const option = readOption(rest.slice(0, 2), set)
    if (option === undefined) {
      return undefined
    }
    rest = rest.slice(option.words.length)
  }
  return rest
}

function findTool(words: readonly Word[]): readonly Word[] | undefined {
  const index = words.findIndex(({ text }) => !PREFIX_WORD.test(text))
  const rest = index === -1 ? [] : words.slice(index)
  const [tool, subcommand] = rest.map(({ text }) => text)
  const isPythonRunner = tool === PYTHON_RUNNER[0] && subcommand === PYTHON_RUNNER[1]
  const wrapper = WRAPPERS.get(isPythonRunner ? PYTHON_RUNNER.join(' ') : (tool ?? ''))
  if (wrapper === undefined) {
    return rest
  }
  const wrapped = findWrapped(rest.slice(isPythonRunner ? 2 : 1), wrapper)
  return wrapped === undefined ? undefined : findTool(wrapped)
}

export function readInvocation({ words }: SimpleCommand): Invocation {
  const rest = findTool(words)
  if (rest === undefined) {
    return { tool: UNKNOWN_TOOL, prefix: [], parameters: words }
  }
  const [word] = rest
  const tool = word === undefined || word.isLiteral ? (word?.text ?? '') : UNKNOWN_TOOL
  return {
    tool: tool.replace(SYSTEM_FOLDER, '').replace(EXECUTABLE_SUFFIX, ''),
    prefix: words.slice(0, words.length - rest.length),
    parameters: rest.slice(1),
  }
}

export function parseParameters(words: readonly Word[], set: OptionSet): ParsedParameters | undefined {
  const options: Option[] = []
  const operands: Word[] = []
  for (let index = 0; index < words.length; ) {
    const [word, next] = words.slice(index, index + 2)
    if (word === undefined || word.text === END_OF_OPTIONS) {
      return { options, operands: [...operands, ...words.slice(index + 1)] }
    }
    if (!isOption(word)) {
      if (operands.length === 0 && canSplit(word)) {
        return undefined
      }
      operands.push(word)
      index += 1
      continue
    }
    const option = readOption(next === undefined ? [word] : [word, next], set)
    if (option === undefined) {
      return undefined
    }
    options.push(option)
    index += option.words.length
  }
  return { options, operands }
}

export function readGitCommand(words: readonly Word[]): GitCommand {
  let isConfigured = false
  for (let index = 0; index < words.length; index += 1) {
    const text = words[index]?.text ?? ''
    if (text === GIT_DIRECTORY || text === GIT_SETTING) {
      isConfigured ||= text === GIT_SETTING
      index += 1
    } else if (!GIT_PAGER_FLAGS.includes(text)) {
      return { name: text, parameters: words.slice(index + 1), isConfigured }
    }
  }
  return { name: '', parameters: [], isConfigured }
}
