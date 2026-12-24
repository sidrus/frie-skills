export type Span = { readonly start: number; readonly end: number }
export type Word = Span & {
  readonly text: string
  readonly isLiteral: boolean
  readonly isExpandable: boolean
  readonly hasParameter: boolean
  readonly quotedSpans: readonly Span[]
}
export type Heredoc = { readonly body: Span; readonly isLiteral: boolean }
export type SimpleCommand = {
  readonly words: readonly Word[]
  readonly targets: readonly Word[]
  readonly heredocs: readonly Heredoc[]
}

type WordDraft = {
  start: number
  end: number
  text: string
  isLiteral: boolean
  isExpandable: boolean
  hasParameter: boolean
  quotedSpans: Span[]
}
type HeredocDraft = {
  readonly delimiter: string
  readonly isIndented: boolean
  readonly isQuoted: boolean
  body: Span
  isLiteral: boolean
}
type CommandDraft = { words: WordDraft[]; targets: WordDraft[]; heredocs: HeredocDraft[] }
type Frame = {
  readonly closer: string
  isInQuotes: boolean
  redirect: string
  word: WordDraft | undefined
  command: CommandDraft
}
type Reader = {
  readonly source: string
  readonly frames: Frame[]
  readonly openHeredocs: HeredocDraft[]
  readonly commands: CommandDraft[]
  position: number
  isCertain: boolean
}
type Token = Span & { readonly text: string; readonly next: string }
type Piece = Span & { readonly text: string; readonly isQuoted: boolean }

const ARITHMETIC = String.raw`\$\(\([^()<\x60'"\\;]*\)\)`
const PARAMETER = String.raw`\$(?:\{[!#]?\w+(?:\[[\w@*]+\])?(?:[%#^,/]{1,2}[^{}'"\x60$<()\\]*)?\}|\w+|[@*#?!$-])`
const CODE_TOKEN = new RegExp(
  [
    String.raw`\\[\s\S]`,
    String.raw`\$'(?:\\[\s\S]|[^'\\])*'`,
    "'[^']*'",
    ARITHMETIC,
    String.raw`[$<>]\(`,
    PARAMETER,
    String.raw`\d*<<-?(?!<)`,
    String.raw`&>>?|\d*>\|`,
    String.raw`\d*[<>]+&?\d*`,
    String.raw`[;&|\n]+`,
    String.raw`[ \t]+`,
    String.raw`[^\\'"$\x60();&|<>\s]+`,
    String.raw`[\s\S]`,
  ].join('|'),
  'y',
)
const QUOTED_TOKEN = new RegExp(
  [String.raw`\\[\s\S]`, ARITHMETIC, String.raw`\$\(`, PARAMETER, String.raw`[^\\"$\x60]+`, String.raw`[\s\S]`].join('|'),
  'y',
)
const COMMENT = /[^\n]*/y
const SEPARATOR = /^[;&|\n]+$/
const BLANK = /^[ \t]/
const OTHER_WHITESPACE = /^\s/
const SUBSTITUTION_START = /^[$<>]\($/
const PARAMETER_TOKEN = /^\$[^'(]|^\$\(\(/
const REDIRECT = /^(\d*[<>]|&>)/
const NUMBERED_REDIRECT = /^\d/
const COMPLETE_REDIRECT = /[<>]&?\d+$/
const HEREDOC_REDIRECT = /^\d*<<-?$/
const QUOTED_PIECE = /^(\\|'|\$')/
const QUOTED_ESCAPE = /^\\[$`"\\]$/
const ANSI_ESCAPE = /^\$'[^]*\\/
const EXPANSION = /[*?[]|\{(?!\})/
const EMPTY_GROUP = /\([ \t]*\)/y
const ARITHMETIC_SPACE = /\s+/g
const LINE_CONTINUATION = '\\\n'
const LEADING_TABS = /^\t+/
const SUBSTITUTION = /\$\(|`/
const UNMODELED_COMMANDS = ['alias', 'case', 'coproc', 'function', 'select']

function createCommand(): CommandDraft {
  return { words: [], targets: [], heredocs: [] }
}

function createFrame(closer: string): Frame {
  return { closer, isInQuotes: false, redirect: '', word: undefined, command: createCommand() }
}

function matchAt(pattern: RegExp, source: string, position: number): string {
  pattern.lastIndex = position
  return pattern.exec(source)?.[0] ?? ''
}

function takeToken(reader: Reader, pattern: RegExp): Token {
  const start = reader.position
  const text = matchAt(pattern, reader.source, start)
  const end = start + text.length
  reader.position = end
  return { start, end, text, next: reader.source.charAt(end) }
}

function addPiece(frame: Frame, { start, end, text, isQuoted }: Piece): WordDraft {
  const word = frame.word ?? {
    start,
    end,
    text: '',
    isLiteral: true,
    isExpandable: false,
    hasParameter: false,
    quotedSpans: [],
  }
  word.end = end
  word.text += text
  if (isQuoted) {
    word.quotedSpans.push({ start, end })
  }
  frame.word = word
  return word
}

function openHeredoc(reader: Reader, frame: Frame, word: WordDraft): void {
  const heredoc: HeredocDraft = {
    delimiter: word.text,
    isIndented: frame.redirect.endsWith('-'),
    isQuoted: word.quotedSpans.length > 0,
    body: { start: word.end, end: word.end },
    isLiteral: false,
  }
  reader.isCertain &&= word.isLiteral
  frame.command.heredocs.push(heredoc)
  reader.openHeredocs.push(heredoc)
}

function endWord(reader: Reader, frame: Frame): void {
  const { word, redirect, command } = frame
  if (word === undefined) {
    return
  }
  if (HEREDOC_REDIRECT.test(redirect)) {
    openHeredoc(reader, frame, word)
  } else if (redirect === '') {
    command.words.push(word)
  } else {
    command.targets.push(word)
  }
  frame.word = undefined
  frame.redirect = ''
}

function endCommand(reader: Reader, frame: Frame): void {
  endWord(reader, frame)
  const { words, targets, heredocs } = frame.command
  reader.isCertain &&= !UNMODELED_COMMANDS.includes(words[0]?.text ?? '')
  if (words.length + targets.length + heredocs.length > 0) {
    reader.commands.push(frame.command)
  }
  frame.command = createCommand()
  frame.redirect = ''
}

function readHeredocBody(reader: Reader, heredoc: HeredocDraft): void {
  const { source } = reader
  const start = reader.position
  let lineStart = start
  let isClosed = false
  while (!isClosed && lineStart < source.length) {
    const newline = source.indexOf('\n', lineStart)
    const lineEnd = newline === -1 ? source.length : newline
    const line = source.slice(lineStart, lineEnd)
    isClosed = (heredoc.isIndented ? line.replace(LEADING_TABS, '') : line) === heredoc.delimiter
    heredoc.body = { start, end: isClosed ? lineStart : lineEnd }
    lineStart = lineEnd + 1
  }
  reader.isCertain &&= isClosed
  heredoc.isLiteral = heredoc.isQuoted || !SUBSTITUTION.test(source.slice(start, heredoc.body.end))
  reader.position = Math.min(lineStart, source.length)
}

function openSubstitution(reader: Reader, frame: Frame, { start, end }: Token): void {
  addPiece(frame, { start, end, text: '', isQuoted: false }).isLiteral = false
  reader.frames.push(createFrame(')'))
}

function openGroup(reader: Reader, frame: Frame, token: Token): void {
  const isFunction = matchAt(EMPTY_GROUP, reader.source, token.start) !== ''
  reader.isCertain &&= frame.word === undefined && frame.redirect === '' && token.next !== '(' && !isFunction
  endCommand(reader, frame)
  reader.frames.push(createFrame(')'))
}

function closeFrame(reader: Reader, frame: Frame): void {
  endCommand(reader, frame)
  reader.frames.pop()
  const parent = reader.frames.at(-1)
  if (parent?.word !== undefined) {
    parent.word.end = reader.position
  }
}

function endLine(reader: Reader, frame: Frame, separator: Token): void {
  endCommand(reader, frame)
  const newline = separator.text.indexOf('\n')
  if (newline !== -1 && reader.openHeredocs.length > 0) {
    reader.position = separator.start + newline + 1
    for (const heredoc of reader.openHeredocs.splice(0)) {
      readHeredocBody(reader, heredoc)
    }
  }
}

function openRedirect(reader: Reader, frame: Frame, { text }: Token): void {
  reader.isCertain &&= frame.word === undefined || !NUMBERED_REDIRECT.test(text)
  endWord(reader, frame)
  frame.redirect = COMPLETE_REDIRECT.test(text) ? '' : text
}

function unquote(text: string): string {
  if (text.startsWith("$'")) {
    return text.slice(2, -1)
  }
  return text.startsWith("'") ? text.slice(1, -1) : text.slice(1)
}

function removeArithmeticSpaces(text: string): string {
  return text.startsWith('$((') ? text.replace(ARITHMETIC_SPACE, '') : text
}

function isUnmodeledExpansion({ text, next }: Token): boolean {
  return text === '`' || (text === '$' && next === '{') || (text === '$(' && next === '(')
}

function isUnmodeledCode(token: Token): boolean {
  const { text, next } = token
  return (
    isUnmodeledExpansion(token) ||
    text === "'" ||
    text === ')' ||
    (text === '$' && next === '"') ||
    ANSI_ESCAPE.test(text) ||
    OTHER_WHITESPACE.test(text)
  )
}

function readQuotedToken(reader: Reader, frame: Frame): void {
  const token = takeToken(reader, QUOTED_TOKEN)
  const { start, end, text } = token
  if (text === '"') {
    frame.isInQuotes = false
    addPiece(frame, { start, end, text: '', isQuoted: true })
  } else if (isUnmodeledExpansion(token)) {
    reader.isCertain = false
  } else if (SUBSTITUTION_START.test(text)) {
    openSubstitution(reader, frame, token)
  } else if (text !== LINE_CONTINUATION) {
    const piece = QUOTED_ESCAPE.test(text) ? text.slice(1) : removeArithmeticSpaces(text)
    addPiece(frame, { start, end, text: piece, isQuoted: true }).hasParameter ||= PARAMETER_TOKEN.test(text)
  }
}

function readCodeText(frame: Frame, { start, end, text }: Token): void {
  const isQuoted = QUOTED_PIECE.test(text)
  const isParameter = PARAMETER_TOKEN.test(text)
  const word = addPiece(frame, { start, end, text: isQuoted ? unquote(text) : removeArithmeticSpaces(text), isQuoted })
  word.hasParameter ||= isParameter
  word.isExpandable ||= !isQuoted && !isParameter && EXPANSION.test(text)
}

function readCodeToken(reader: Reader, frame: Frame): void {
  if (frame.word === undefined && reader.source.charAt(reader.position) === '#') {
    takeToken(reader, COMMENT)
    return
  }
  const token = takeToken(reader, CODE_TOKEN)
  const { text } = token
  if (text === frame.closer) {
    closeFrame(reader, frame)
  } else if (SEPARATOR.test(text)) {
    endLine(reader, frame, token)
  } else if (BLANK.test(text)) {
    endWord(reader, frame)
  } else if (isUnmodeledCode(token)) {
    reader.isCertain = false
  } else if (SUBSTITUTION_START.test(text)) {
    openSubstitution(reader, frame, token)
  } else if (REDIRECT.test(text)) {
    openRedirect(reader, frame, token)
  } else if (text === '(') {
    openGroup(reader, frame, token)
  } else if (text === '"') {
    frame.isInQuotes = true
    addPiece(frame, { ...token, text: '', isQuoted: true })
  } else if (text !== LINE_CONTINUATION) {
    readCodeText(frame, token)
  }
}

export function parseCommands(source: string): readonly SimpleCommand[] | undefined {
  const root = createFrame('')
  const reader: Reader = {
    source,
    frames: [root],
    openHeredocs: [],
    commands: [],
    position: 0,
    isCertain: true,
  }
  while (reader.isCertain && reader.position < source.length) {
    const frame = reader.frames.at(-1) ?? root
    if (frame.isInQuotes) {
      readQuotedToken(reader, frame)
    } else {
      readCodeToken(reader, frame)
    }
  }
  endCommand(reader, root)
  const isComplete = reader.frames.length === 1 && !root.isInQuotes && reader.openHeredocs.length === 0
  return reader.isCertain && isComplete ? reader.commands : undefined
}
