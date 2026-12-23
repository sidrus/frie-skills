export type Span = { readonly start: number; readonly end: number }
export type Word = Span & {
  readonly text: string
  readonly isLiteral: boolean
  readonly isExpandable: boolean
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
}
type Piece = Span & { readonly text: string; readonly isQuoted: boolean }

const CODE_TOKEN =
  /\\[\s\S]|\$'(?:\\[\s\S]|[^'\\])*'|'[^']*'|\$\(|\d*<<-?(?!<)|\d*[<>]+&?\d*|[;&|\n]+|[^\S\n]+|[^\\'"$`();&|<>\s]+|[\s\S]/y
const QUOTED_TOKEN = /\\[\s\S]|\$\(|[^\\"$`]+|[\s\S]/y
const COMMENT = /[^\n]*/y
const SEPARATOR = /^[;&|\n]/
const WHITESPACE = /^\s/
const REDIRECT = /^\d*[<>]/
const COMPLETE_REDIRECT = /[<>]&?\d+$/
const HEREDOC_REDIRECT = /^\d*<<-?$/
const QUOTED_PIECE = /^(\\|'|\$')/
const QUOTED_ESCAPE =/^\\[$`"\\]$/
const LINE_CONTINUATION = '\\\n'
const LEADING_TABS = /^\t+/
const PARAMETER_BRACE = /^\{/
const EXPANSION = /[*?[{]/
const SUBSTITUTION = /\$\(|`/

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

function addPiece(frame: Frame, { start, end, text, isQuoted }: Piece): void {
  const word = frame.word ?? { start, end, text: '', isLiteral: true, isExpandable: false, quotedSpans: [] }
  word.end = end
  word.text += text
  if (isQuoted) {
    word.quotedSpans.push({ start, end })
  }
  frame.word = word
}

function markExpansion(reader: Reader, word: WordDraft, piece: Span): void {
  const text = reader.source.slice(piece.start, piece.end)
  const isParameter = reader.source.charAt(piece.start - 1) === '$'
  word.isExpandable ||= EXPANSION.test(isParameter ? text.replace(PARAMETER_BRACE, '') : text)
}

function openHeredoc(reader: Reader, frame: Frame, word: WordDraft): void {
  const heredoc: HeredocDraft = {
    delimiter: word.text,
    isIndented: frame.redirect.endsWith('-'),
    isQuoted: word.quotedSpans.length > 0,
    body: { start: word.end, end: word.end },
    isLiteral: false,
  }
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
  heredoc.isLiteral = heredoc.isQuoted || !SUBSTITUTION.test(source.slice(start, heredoc.body.end))
  reader.position = Math.min(lineStart, source.length)
}

function openSubstitution(reader: Reader, frame: Frame, token: Span): void {
  addPiece(frame, { ...token, text: '', isQuoted: false })
  if (frame.word !== undefined) {
    frame.word.isLiteral = false
  }
  reader.frames.push(createFrame(reader.source.charAt(token.start) === '`' ? '`' : ')'))
}

function closeFrame(reader: Reader, frame: Frame): void {
  endCommand(reader, frame)
  reader.frames.pop()
  const parent = reader.frames.at(-1)
  if (parent?.word !== undefined) {
    parent.word.end = reader.position
  }
}

function endLine(reader: Reader, frame: Frame, separator: Span): void {
  endCommand(reader, frame)
  const newline = reader.source.slice(separator.start, separator.end).indexOf('\n')
  if (newline !== -1 && reader.openHeredocs.length > 0) {
    reader.position = separator.start + newline + 1
    for (const heredoc of reader.openHeredocs.splice(0)) {
      readHeredocBody(reader, heredoc)
    }
  }
}

function unquote(token: string): string {
  if (token.startsWith("$'")) {
    return token.slice(2, -1)
  }
  return token.startsWith("'") ? token.slice(1, -1) : token.slice(1)
}

function readQuotedToken(reader: Reader, frame: Frame): void {
  const start = reader.position
  const token = matchAt(QUOTED_TOKEN, reader.source, start)
  const end = start + token.length
  reader.position = end
  if (token === '"') {
    frame.isInQuotes = false
    addPiece(frame, { start, end, text: '', isQuoted: true })
  } else if (token === '$(' || token === '`') {
    openSubstitution(reader, frame, { start, end })
  } else if (token !== LINE_CONTINUATION) {
    addPiece(frame, { start, end, text: QUOTED_ESCAPE.test(token) ? token.slice(1) : token, isQuoted: true })
  }
}

function readCodeToken(reader: Reader, frame: Frame): void {
  const start = reader.position
  const isComment = frame.word === undefined && reader.source.charAt(start) === '#'
  const token = matchAt(isComment ? COMMENT : CODE_TOKEN, reader.source, start)
  const end = start + token.length
  reader.position = end
  if (isComment || token === LINE_CONTINUATION) {
    return
  }
  if (token === frame.closer) {
    closeFrame(reader, frame)
  } else if (SEPARATOR.test(token)) {
    endLine(reader, frame, { start, end })
  } else if (WHITESPACE.test(token)) {
    endWord(reader, frame)
  } else if (REDIRECT.test(token)) {
    endWord(reader, frame)
    frame.redirect = COMPLETE_REDIRECT.test(token) ? '' : token
  } else if (token === '"') {
    frame.isInQuotes = true
    addPiece(frame, { start, end, text: '', isQuoted: true })
  } else if (token === '$(' || token === '`') {
    openSubstitution(reader, frame, { start, end })
  } else if (token === '(' || token === ')') {
    endCommand(reader, frame)
    if (token === '(') {
      reader.frames.push(createFrame(')'))
    }
  } else {
    const isQuoted = QUOTED_PIECE.test(token)
    addPiece(frame, { start, end, text: isQuoted ? unquote(token) : token, isQuoted })
    if (!isQuoted && frame.word !== undefined) {
      markExpansion(reader, frame.word, { start, end })
    }
  }
}

export function parseCommands(source: string): readonly SimpleCommand[] | undefined {
  const root = createFrame('')
  const reader: Reader = { source, frames: [root], openHeredocs: [], commands: [], position: 0 }
  while (reader.position < source.length) {
    const frame = reader.frames.at(-1) ?? root
    if (frame.isInQuotes) {
      readQuotedToken(reader, frame)
    } else if (source.startsWith("'", reader.position) && !source.includes("'", reader.position + 1)) {
      return undefined
    } else {
      readCodeToken(reader, frame)
    }
  }
  endCommand(reader, root)
  return reader.frames.length === 1 && !root.isInQuotes ? reader.commands : undefined
}
