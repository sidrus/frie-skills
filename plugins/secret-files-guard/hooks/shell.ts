type Frame = { readonly closer: string; readonly isQuoted: boolean; readonly isInert: boolean; tool: string }
type Heredoc = { readonly before: string; readonly header: string; readonly isLiteral: boolean }

const EXISTENCE_TEST =
  /(?<=(^|[;&|(!]|\b(if|elif|while|until))\s*)(\btest|\[\[?)\s+-[edfhLrsx]\s+("[^"$`]*"|'[^']*'|[^\s;&|\]$`"']+)\s*(\]\]?)?/gm
const ASSIGNMENTS = String.raw`(\w+=("[^"]*"|'[^']*'|[^\s;&|"'])*\s+)*`
const COMMAND_START = String.raw`(^|[;&|(\x60]|\b(do|then|else|if|while|xargs)\s)\s*${ASSIGNMENTS}`
const ARGUMENT_TEXT = String.raw`("[^"]*"|'[^']*'|\\\n|[^;&|\n"'])`
const INERT_VALUE = String.raw`("[^"$\x60]*"|'[^']*'|[^\s;&|$\x60"']+)`
const GIT_OPTIONS = String.raw`(\s+-\S*(\s+("[^"]*"|'[^']*'|[^\s"'-]\S*))?)*`
const GIT_MESSAGE = new RegExp(
  String.raw`(?<=${COMMAND_START}git${GIT_OPTIONS}\s+(commit|tag|merge|stash|notes)\b${ARGUMENT_TEXT}*\s(-m|--message)[=\s])("[^"$\x60]*"|'[^']*')`,
  'gm',
)
const FILTER_EXCLUSION = new RegExp(
  String.raw`(?=--exclude|-g|--i?glob)(?<=${COMMAND_START}([ef]?grep|rg|tar|rsync|du)\b((?!\s--\s)${ARGUMENT_TEXT})*\s)(--exclude(-dir)?[=\s]\s*|(-g\s*|--i?glob[=\s]\s*)(?=["']?!))${INERT_VALUE}`,
  'gm',
)
const PATHSPEC_EXCLUSION = new RegExp(
  String.raw`(?=["']?:(!|\^|\(exclude\)))(?<=${COMMAND_START}git\b${ARGUMENT_TEXT}*\s)${INERT_VALUE}`,
  'gm',
)
const SEARCH_FLAG = [
  String.raw`-[A-Za-dh-z]*[ABCm]\s*\d+`,
  '-[A-Za-dh-z]+',
  '--(colou?r|line-number|ignore-case|recursive|files-with(out)?-match(es)?|count|only-matching|extended-regexp|fixed-strings|perl-regexp|invert-match|word-regexp|no-filename|with-filename|no-heading|hidden|no-ignore)',
  String.raw`--(colou?r|include|exclude|exclude-dir|max-count|context|after-context|before-context|type|glob)=\S+`,
].join('|')
const SEARCH_PATTERN = new RegExp(
  String.raw`(?<=${COMMAND_START}(git\s+)?([ef]?grep|rg)(\s+(${SEARCH_FLAG}))*\s+(-[A-Za-dh-z]*e\s+)?)("(\\.|\$(?!\()|[^"\\$\x60])*"|'[^']*'|[^\s;&|<>$\x60"'()-][^\s;&|<>$\x60"'()]*)`,
  'gm',
)

const HEREDOC =
  /^((?:(?:(?!<<).)*\\\n){0,20}.*)(?<!<)<<(?!<)-?[ \t]*(['"]?)([\w-]+)\2(?![^\s;&|<>()])(.*)\n([\s\S]*?)^[ \t]*\3[ \t]*$/gm
const UNCOMMENTED_TEXT = String.raw`("[^"]*"|'[^']*'|[^"'#<]|<(?!<))*`
const UNCOMMENTED_HEADER = new RegExp(`^${UNCOMMENTED_TEXT}$`)
const TEXT_WRITER = /(^|[;&(])\s*(cat\b[^|;&]*>|tee\b)[^|]*$/
const MESSAGE_OPTION = new RegExp(
  String.raw`^${UNCOMMENTED_TEXT}(^|[;&|(])\s*${ASSIGNMENTS}(git|gh)\b("[^"]*"|'[^']*'|[^;&|"'#<])*\s((-m|--message|--body|--notes)[=\s]\s*"\$\(\s*cat|(-F|--file|--body-file|--notes-file)[=\s]\s*-)\s*$`,
)
const SUBSTITUTION = /\$\(|`/
const JOINED_TEXT = /\\\n|\d*>&\d+|&>/g
const COMMAND_SEPARATORS = /[;&|()\n`]+/
const HARMLESS_COMMAND =
  /^\s*(\w+=\S*(\s+|$))*((cat|tee|cd|mkdir|ls|echo|printf|git|gh|wc|head|tail|cp|mv|rm|true)(\s|$)|["']*\s*$)/
const NON_SHELL_TEXT = /\b(python[\d.]*|node|ruby|perl|psql|sqlite3)\b|\.(py|m?js|ts|rb|lua|md|txt|json|html)\b/
const SHELL_RUNNER = /(?<![\w.-])((ba|z|da|k)?sh|eval|source|ssh)(?![\w.-])/
const FILE_RUNNER = new RegExp(String.raw`\bchmod\b|(^|[;&|(\n])\s*${ASSIGNMENTS}(\.\s|(\.{1,2}|~)?/)`)

const CODE_TOKEN =
  /\\[\s\S]|\$'(?:\\[\s\S]|[^'\\])*'|'[^']*'|\$\(|(?<![^\s;&|(])#[^\n]*|\d*[<>]+&?\d*|[;&|\n]+|[^\S\n]+|[^\\'"$`();&|<>\s]+|[\s\S]/y
const QUOTED_TOKEN = /\\[\s\S]|\$\(|[^\\"$`]+|[\s\S]/y
const SEPARATOR = /^[;&|\n]/
const WORD = /^[^\s\\'"$`()<>-]/
const COMMAND_PREFIX = /^(\w+=.*|then|do|else|if|while|until|!|\{|time|sudo|xargs|uv|run)$/
const TEXT_TOOL = /^([ef]?grep|rg|sed|g?awk|jq|echo|printf|python[\d.]*|node)$/
const GLOB_OPTION = /\s(-g|--i?glob|--include)[=\s]*$/
const LITERAL = /^(\\|'|\$')/
const WILDCARD = /[*?[]/g

function rewriteHeredocs(command: string, isDropped: (heredoc: Heredoc) => boolean): string {
  return command.replace(HEREDOC, (text, before: string, quote: string, _tag, after: string, body: string) => {
    const header = before + after
    const isLiteral = quote !== '' || !SUBSTITUTION.test(body)
    return isDropped({ before, header, isLiteral }) ? header : text
  })
}

function removeHeredocBodies(command: string): string {
  return rewriteHeredocs(command, () => true)
}

function hasOnlyHarmlessCommands(command: string): boolean {
  return command
    .replace(JOINED_TEXT, ' ')
    .split(COMMAND_SEPARATORS)
    .every(segment => HARMLESS_COMMAND.test(segment))
}

function isWrittenByTextTool({ before, header }: Heredoc): boolean {
  return UNCOMMENTED_HEADER.test(before) && TEXT_WRITER.test(header)
}

function removeWrittenText(command: string): string {
  const isOnlyWritten = hasOnlyHarmlessCommands(removeHeredocBodies(command))
  return rewriteHeredocs(
    command,
    heredoc =>
      heredoc.isLiteral && ((isOnlyWritten && isWrittenByTextTool(heredoc)) || MESSAGE_OPTION.test(heredoc.header)),
  )
}

function removeInterpreterInput(command: string): string {
  return FILE_RUNNER.test(removeHeredocBodies(command))
    ? command
    : rewriteHeredocs(command, ({ header, isLiteral }) => isLiteral && NON_SHELL_TEXT.test(header))
}

export function removeInertText(command: string): string {
  return removeWrittenText(command)
    .replace(EXISTENCE_TEST, '')
    .replace(GIT_MESSAGE, '')
    .replace(FILTER_EXCLUSION, '')
    .replace(PATHSPEC_EXCLUSION, '')
    .replace(SEARCH_PATTERN, '')
}

function readToken(command: string, position: number, isQuoted: boolean): string {
  const pattern = isQuoted ? QUOTED_TOKEN : CODE_TOKEN
  pattern.lastIndex = position
  return pattern.exec(command)?.[0] ?? command.charAt(position)
}

function openFrame(token: string, tool: string, isInert: boolean): Frame | undefined {
  switch (token) {
    case '"':
      return { closer: '"', isQuoted: true, isInert, tool }
    case '`':
      return { closer: '`', isQuoted: false, isInert: false, tool: '' }
    case '(':
    case '$(':
      return { closer: ')', isQuoted: false, isInert: false, tool: '' }
    default:
      return undefined
  }
}

function readTool(token: string, tool: string): string {
  if (SEPARATOR.test(token)) {
    return ''
  }
  const isToolName = tool === '' && WORD.test(token) && !COMMAND_PREFIX.test(token)
  return isToolName ? (token.split('/').pop() ?? token).replace(/\.exe$/, '') : tool
}

function maskFrames(command: string): string | undefined {
  const frames: Frame[] = [{ closer: '', isQuoted: false, isInert: false, tool: '' }]
  let masked = ''
  for (let position = 0; position < command.length; ) {
    const frame = frames.at(-1)
    if (frame === undefined) {
      return undefined
    }
    const token = readToken(command, position, frame.isQuoted)
    position += token.length
    const isInert = frame.isQuoted ? frame.isInert : TEXT_TOOL.test(frame.tool) && !GLOB_OPTION.test(masked)
    const opened = token === frame.closer ? undefined : openFrame(token, frame.tool, isInert)
    if (token === frame.closer) {
      frames.pop()
    } else if (opened !== undefined) {
      frames.push(opened)
    } else if (!frame.isQuoted) {
      frame.tool = readTool(token, frame.tool)
    }
    masked += isInert && (frame.isQuoted || LITERAL.test(token)) ? token.replace(WILDCARD, '_') : token
  }
  return frames.length === 1 ? masked : undefined
}

export function maskInertWildcards(command: string): string {
  if (SHELL_RUNNER.test(removeHeredocBodies(command))) {
    return command
  }
  const text = removeInterpreterInput(command)
  return text.includes('<<') ? text : (maskFrames(text) ?? text)
}
