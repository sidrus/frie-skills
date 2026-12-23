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

export const SUBSTITUTED_TOOL = '$()'

const COMMAND_PREFIX =/^(\w+=[\s\S]*|then|do|else|elif|if|while|until|!|\{|time|sudo|xargs|uv|run)$/
const SYSTEM_FOLDER = /^\/(usr\/(local\/)?)?bin\//
const EXECUTABLE_SUFFIX = /\.exe$/
const LONG_OPTION = /^--([\w-]+)(?:=([\s\S]*))?$/
const GIT_DIRECTORY = '-C'
const GIT_SETTING = '-c'
const GIT_PAGER_FLAGS = ['--no-pager', '-P']

export function readInvocation({ words }: SimpleCommand): Invocation {
  const index = words.findIndex(({ text }) => !text.startsWith('-') && !COMMAND_PREFIX.test(text))
  const position = index === -1 ? words.length : index
  const word = words[position]
  const tool = word === undefined || word.isLiteral ? (word?.text ?? '') : SUBSTITUTED_TOOL
  return {
    tool: tool.replace(SYSTEM_FOLDER, '').replace(EXECUTABLE_SUFFIX, ''),
    prefix: words.slice(0, position),
    parameters: words.slice(position + 1),
  }
}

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

export function parseParameters(words: readonly Word[], set: OptionSet): ParsedParameters | undefined {
  const options: Option[] = []
  const operands: Word[] = []
  const rest = [...words]
  for (let word = rest.shift(); word !== undefined; word = rest.shift()) {
    if (word.text === '--') {
      return { options, operands: [...operands, ...rest] }
    }
    if (!word.text.startsWith('-') || word.text === '-') {
      operands.push(word)
      continue
    }
    const option = word.text.startsWith('--') ? readLongOption(word.text, set) : readShortOptions(word.text, set)
    if (option === undefined) {
      return undefined
    }
    const next = option.isValued && option.value === undefined ? rest.shift() : undefined
    options.push({
      name: option.name,
      value: option.value ?? next?.text,
      words: next === undefined ? [word] : [word, next],
    })
  }
  return { options, operands }
}

export function readGitCommand(words: readonly Word[]): GitCommand {
  let isConfigured = false
  const rest = [...words]
  for (let word = rest.shift(); word !== undefined; word = rest.shift()) {
    if (word.text === GIT_DIRECTORY || word.text === GIT_SETTING) {
      isConfigured ||= word.text === GIT_SETTING
      rest.shift()
    } else if (!GIT_PAGER_FLAGS.includes(word.text)) {
      return { name: word.text, parameters: rest, isConfigured }
    }
  }
  return { name: '', parameters: [], isConfigured }
}
