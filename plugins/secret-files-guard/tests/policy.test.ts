import { describe, expect, test } from 'claude-code/testing'
import { reachesSecret, type ToolInput } from '../hooks/policy'
import { buildBash, buildRead } from './support'

type Case = readonly [name: string, call: ToolInput, isReached: boolean]

const DENY = true
const ALLOW = false

const ENVIRONMENT_CASES: readonly Case[] = [
  ['Read .env', buildRead('/repo/.env'), DENY],
  ['Read .env.local', buildRead('/repo/.env.local'), DENY],
  ['Read .env.production', buildRead('/repo/.env.production'), DENY],
  ['Read prod.env', buildRead('/repo/prod.env'), DENY],
  ['Read .env.example', buildRead('/repo/.env.example'), ALLOW],
  ['Read .env.ctmpl', buildRead('/repo/.env.ctmpl'), ALLOW],
  ['Read .env.sample', buildRead('/repo/.env.sample'), ALLOW],
  ['Read .env.template', buildRead('/repo/.env.template'), ALLOW],
  ['Read .env.dist', buildRead('/repo/.env.dist'), ALLOW],
  ['Read .env.defaults', buildRead('/repo/.env.defaults'), ALLOW],
  ['Bash cp .env.sample over .env', buildBash('cp .env.sample .env'), DENY],
  ['Read .envrc', buildRead('/home/u/.envrc'), DENY],
  ['Read /proc/self/environ', buildRead('/proc/self/environ'), DENY],
  ['Bash cat a process environ', buildBash('cat /proc/1/environ'), DENY],
  ['Bash cat a thread environ', buildBash('cat /proc/self/task/1/environ'), DENY],
  ['Bash cat .env', buildBash('cat .env'), DENY],
  ['Monitor tail .env', { tool: 'Monitor', command: 'tail -f .env', description: 'watch', timeout_ms: 1000 }, DENY],
  ['PowerShell Get-Content .env', { tool: 'PowerShell', command: 'Get-Content .env' }, DENY],
  ['PowerShell glob behind a backslash path', { tool: 'PowerShell', command: 'Get-Content .\\.e*' }, DENY],
]

const LOCAL_SETTINGS_CASES: readonly Case[] = [
  ['Read appsettings.Local.json', buildRead('/repo/appsettings.Local.json'), DENY],
  ['Read appsettings.json', buildRead('/repo/appsettings.json'), ALLOW],
  ['Read a normal file', buildRead('/repo/README.md'), ALLOW],
  ['Read a file whose name ends in local.json', buildRead('/repo/nonlocal.json'), ALLOW],
  ['Read settings.local.json', buildRead('/repo/.claude/settings.local.json'), DENY],
  ['Read local.json', buildRead('/repo/local.json'), DENY],
  ['Bash glob over appsettings', buildBash('cat appsettings*'), DENY],
]

const TOOL_CREDENTIAL_CASES: readonly Case[] = [
  ['Read .npmrc', buildRead('/home/u/.npmrc'), DENY],
  ['Read .pypirc', buildRead('/home/u/.pypirc'), DENY],
  ['Read .netrc', buildRead('/home/u/.netrc'), DENY],
  ['Read _netrc', buildRead('/home/u/_netrc'), DENY],
  ['Read .git-credentials', buildRead('/home/u/.git-credentials'), DENY],
  ['Read .pgpass', buildRead('/home/u/.pgpass'), DENY],
  ['Read .my.cnf', buildRead('/home/u/.my.cnf'), DENY],
  ['Read .vault-token', buildRead('/home/u/.vault-token'), DENY],
  ['Read .claude/.credentials.json', buildRead('/home/u/.claude/.credentials.json'), DENY],
  ['Read gh hosts.yml', buildRead('/home/u/.config/gh/hosts.yml'), DENY],
  ['Bash cat .npmrc', buildBash('cat .npmrc'), DENY],
]

const CLOUD_CASES: readonly Case[] = [
  ['Read .aws/credentials', buildRead('/home/u/.aws/credentials'), DENY],
  ['Read .aws/config', buildRead('/home/u/.aws/config'), ALLOW],
  ['Read .kube/config', buildRead('/home/u/.kube/config'), DENY],
  ['Read .docker/config.json', buildRead('/home/u/.docker/config.json'), DENY],
  ['Read a repo docker/config.json', buildRead('/repo/docker/config.json'), ALLOW],
  ['Read terraform.tfstate', buildRead('/repo/infra/terraform.tfstate'), DENY],
  ['Read terraform.tfstate.backup', buildRead('/repo/infra/terraform.tfstate.backup'), DENY],
  ['Read gcloud application default credentials', buildRead('/home/u/.config/gcloud/application_default_credentials.json'), DENY],
  ['Read gcloud credentials.db', buildRead('/home/u/.config/gcloud/credentials.db'), DENY],
  ['Read gcloud properties', buildRead('/home/u/.config/gcloud/configurations/config_default'), ALLOW],
  ['Read Azure MSAL token cache', buildRead('/home/u/.azure/msal_token_cache.json'), DENY],
  ['Read Azure profile', buildRead('/home/u/.azure/azureProfile.json'), ALLOW],
  ['Bash cat .aws/credentials', buildBash('cat ~/.aws/credentials'), DENY],
  ['Bash terraform show tfstate', buildBash('terraform show terraform.tfstate'), DENY],
]

const DOTNET_CASES: readonly Case[] = [
  ['Read a UserSecrets file on Linux', buildRead('/home/u/.microsoft/usersecrets/abc/notes.txt'), DENY],
  ['Read a UserSecrets file on Windows', buildRead('/mnt/c/Users/u/AppData/Roaming/Microsoft/UserSecrets/abc/notes.txt'), DENY],
  ['Bash ls UserSecrets', buildBash('ls ~/.microsoft/usersecrets/'), DENY],
  ['dotnet user-secrets list', buildBash('dotnet user-secrets list'), DENY],
  ['dotnet user-secrets list with a project', buildBash('dotnet user-secrets --project src/Api list --json'), DENY],
  ['dotnet user-secrets set', buildBash('dotnet user-secrets set "Api:Url" "https://localhost"'), ALLOW],
  ['dotnet user-secrets init', buildBash('dotnet user-secrets init --project src/Api'), ALLOW],
]

const NAMED_SECRET_CASES: readonly Case[] = [
  ['Read secrets.json', buildRead('/repo/config/secrets.json'), DENY],
  ['Read client_secret.yaml', buildRead('/repo/config/client_secret.yaml'), DENY],
  ['Read app-secrets.yml', buildRead('/repo/config/app-secrets.yml'), DENY],
  ['Read secret.toml', buildRead('/repo/config/secret.toml'), DENY],
  ['Read db.secret.properties', buildRead('/repo/config/db.secret.properties'), DENY],
  ['Read secrets.ini', buildRead('/repo/config/secrets.ini'), DENY],
  ['Read SecretRotation.cs', buildRead('/repo/src/SecretRotation.cs'), ALLOW],
  ['Read secrets.md', buildRead('/repo/docs/secrets.md'), ALLOW],
]

const KEY_CASES: readonly Case[] = [
  ['Read id_rsa', buildRead('/home/u/.ssh/id_rsa'), DENY],
  ['Read id_ed25519_work', buildRead('/home/u/.ssh/id_ed25519_work'), DENY],
  ['Read id_rsa.pub', buildRead('/home/u/.ssh/id_rsa.pub'), ALLOW],
  ['Read server.pem', buildRead('/repo/certs/server.pem'), DENY],
  ['Read cert.pfx', buildRead('/repo/certs/cert.pfx'), DENY],
  ['Read cert.p12', buildRead('/repo/certs/cert.p12'), DENY],
  ['Read tls.key', buildRead('/repo/certs/tls.key'), DENY],
  ['Read a .jks keystore', buildRead('/repo/keys/release.jks'), DENY],
  ['Read a .keystore file', buildRead('/repo/keys/release.keystore'), DENY],
  ['Bash cat id_rsa', buildBash('cat ~/.ssh/id_rsa'), DENY],
  ['Bash row.key', buildBash("node -e 'rows.map(row => row.key)'"), ALLOW],
]

const SHELL_SPELLING_CASES: readonly Case[] = [
  ['Bash single-quote split', buildBash("cat .e''nv"), DENY],
  ['Bash double-quote split', buildBash('cat .e""nv'), DENY],
  ['Bash backslash escape', buildBash('cat .\\env'), DENY],
  ['Bash brace expansion', buildBash('cat .{e,}nv'), DENY],
  ['Bash nested brace expansion', buildBash('cat .{x,e{n,}}v'), DENY],
  ['Bash brace expansion after a word with 256 expansions', buildBash('echo {a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}; cat .{e,}nv'), DENY],
  ['Bash brace expansion over normal files', buildBash('cat {README,CHANGELOG}.md'), ALLOW],
  ['Bash extglob .@(env)', buildBash('shopt -s extglob; cat .@(env|x)'), DENY],
  ['Bash extglob .!(x)', buildBash('shopt -s extglob; cat .!(x)'), DENY],
  ['Bash extglob over normal files', buildBash('shopt -s extglob; cat @(README|CHANGELOG).md'), ALLOW],
]

const GLOB_CASES: readonly Case[] = [
  ['Grep glob that can match .env', { tool: 'Grep', pattern: 'x', glob: '.env*' }, DENY],
  ['Grep glob over .key files', { tool: 'Grep', pattern: 'x', glob: '*.key' }, DENY],
  ['Grep glob for one .key file', { tool: 'Grep', pattern: 'x', glob: 'tls.key' }, DENY],
  ['Grep glob over C# and Razor files', { tool: 'Grep', pattern: 'x', glob: '*.{cs,razor}' }, ALLOW],
  ['Grep glob over TypeScript files', { tool: 'Grep', pattern: 'x', glob: '*.{ts,tsx}' }, ALLOW],
  ['Glob pattern **/.e*', { tool: 'Glob', pattern: '**/.e*' }, DENY],
  ['Glob pattern **/*rc', { tool: 'Glob', pattern: '**/*rc' }, DENY],
  ['Glob pattern **/*.cs', { tool: 'Glob', pattern: '**/*.cs' }, ALLOW],
  ['Bash .en*', buildBash('cat .en*'), DENY],
  ['Bash .e?v', buildBash('cat .e?v'), DENY],
  ['Bash .[e]nv', buildBash('cat .[e]nv'), DENY],
  ['Bash .[[:alpha:]]nv', buildBash('cat .[[:alpha:]]nv'), DENY],
  ['Bash negated POSIX class', buildBash('cat .[![:digit:]]nv'), DENY],
  ['Bash caret-negated bracket', buildBash('cat .[^x]nv'), DENY],
  ['Bash .*', buildBash('cat .*'), DENY],
  ['Bash ?env', buildBash("find . -name '?env' -exec cat {} +"), DENY],
  ['Bash [.]env', buildBash('cat [.]env'), DENY],
  ['Bash *env', buildBash("find . -name '*env'"), DENY],
  ['Bash quoted glob', buildBash('find . -name ".e*"'), DENY],
  ['Bash .pg*', buildBash('cat ~/.pg*'), DENY],
  ['Bash *.pem', buildBash('cat *.pem'), DENY],
  ['Bash *.jks', buildBash('cp *.jks /tmp'), DENY],
  ['Bash *.tfstate', buildBash('ls *.tfstate'), DENY],
  ['Bash *secret*.json', buildBash('cat config/*secret*.json'), DENY],
  ['Bash bare *', buildBash('grep -n foo *'), ALLOW],
  ['Bash *.json', buildBash('ls *.json'), ALLOW],
  ['Bash dotglob then *', buildBash('shopt -s dotglob; cat *'), DENY],
  ['Bash GLOBIGNORE then *', buildBash('GLOBIGNORE=x; cat *'), DENY],
]

const EXISTENCE_TEST_CASES: readonly Case[] = [
  ['Bash test bracket', buildBash('[ -d src ] && ls src'), ALLOW],
  ['if [ -f .env ]', buildBash('if [ -f .env ]; then echo yes; fi'), ALLOW],
  ['[ -f .env ] after another command', buildBash('cd src && [ -f .env ] || echo missing'), ALLOW],
  ['test -e .env', buildBash('test -e .env'), ALLOW],
  ['[ -f .env ] alone', buildBash('[ -f .env ] && echo yes'), ALLOW],
  ['[ -f .env ] then cat', buildBash('[ -f .env ] && cat .env'), DENY],
  ['test -e with command substitution', buildBash('test -e "$(cat .env)"'), DENY],
  ['test -n is not an existence check', buildBash('test -n "$(cat .env)"'), DENY],
  ['test -e passed to cat as arguments', buildBash('cat test -e .env'), DENY],
]

const GIT_MESSAGE_CASES: readonly Case[] = [
  ['git commit message that mentions .env', buildBash('git commit -m "Ignore .env files"'), ALLOW],
  ['git commit with two messages that mention .env', buildBash("git commit -m 'Ignore .env' -m 'Covers .env.local too'"), ALLOW],
  ['git commit message followed by cat .env', buildBash('git commit -m "Ignore .env files" && cat .env'), DENY],
  ['git commit message with a command substitution', buildBash('git commit -m "$(cat .env)"'), DENY],
  ['git add of .env before a commit message', buildBash('git add .env && git commit -m "Add settings"'), DENY],
  ['git log -m before a quoted .env pathspec', buildBash('git log -p -m ".env"'), DENY],
]

const CODE_REFERENCE_CASES: readonly Case[] = [
  ['Bash process.env reference', buildBash('node -e "console.log(process.env.HOME)"'), ALLOW],
  ['TypeScript process.env object', buildBash('node -e "console.log(process.env)"'), ALLOW],
  ['TypeScript import.meta.env', buildBash('grep -rn "import.meta.env" src'), ALLOW],
  ['TypeScript import.meta.env member', buildBash('grep -rn "import.meta.env.VITE_API_URL" src'), ALLOW],
  ['TypeScript Deno.env read', buildBash('grep -rn "Deno.env.get" src'), ALLOW],
  ['TypeScript Worker binding', buildBash('grep -rn "c.env.DB" src'), ALLOW],
  ['Read a config.env.ts module', buildRead('/repo/src/config.env.ts'), ALLOW],
  ['Read vite-env.d.ts', buildRead('/repo/src/vite-env.d.ts'), ALLOW],
  ['C# DotNetEnv call', buildBash('grep -rn "DotNetEnv.Env.Load()" src'), ALLOW],
  ['C# environment variable read', buildBash('grep -rn "Environment.GetEnvironmentVariable" src'), ALLOW],
  ['Blazor host environment check', buildBash('grep -rn "builder.HostEnvironment.Environment" Client'), ALLOW],
  ['Python self.env attribute', buildBash('grep -rn "self.env" src'), ALLOW],
  ['TypeScript this.env attribute', buildBash('grep -rn "this.env" src'), ALLOW],
  ['Python gym environment step', buildBash('grep -rn "self.env.step" src'), ALLOW],
  ['Python os.environ read', buildBash('uv run python -c "import os; print(os.environ.get(\'HOME\'))"'), ALLOW],
  ['Python dotenv import', buildBash('grep -rn "from dotenv import load_dotenv" src'), ALLOW],
  ['Java KeyStore import', buildBash('grep -rn "import java.security.KeyStore;" src'), ALLOW],
  ['Java getenv call', buildBash('grep -rn "System.getenv" src'), ALLOW],
  ['NeoForge environment check', buildBash('grep -rn "FMLEnvironment.dist.isClient()" src'), ALLOW],
]

const PATH_FIELD_CASES: readonly Case[] = [
  ['Rider patch touching .env', { tool: 'mcp__rider__apply_patch', input: '*** Update File: src/.env\n+X=1' }, DENY],
  ['Rider read of a normal file', { tool: 'mcp__rider__get_file_text_by_path', pathInProject: 'src/app.cs' }, ALLOW],
  ['MCP read through a filePath field', { tool: 'mcp__fs__read_text_file', filePath: '/repo/.env' }, DENY],
  ['MCP read through a list of paths', { tool: 'mcp__fs__read_files', paths: ['/repo/README.md', '/repo/.env'] }, DENY],
  ['MCP text field that mentions .env', { tool: 'mcp__ado__create_item', description: 'Document the .env setup' }, ALLOW],
  ['LSP call on .env', { tool: 'LSP', filePath: '/repo/.env', operation: 'hover', line: 1, character: 1 }, DENY],
  ['Artifact files map naming .env', { tool: 'Artifact', file_path: '/s/page.html', files: { 'notes.txt': '/repo/.env' } }, DENY],
  ['Artifact files map entry naming .env', { tool: 'Artifact', file_path: '/s/page.html', files: { 'notes.txt': { from: '/repo/.env' } } }, DENY],
  ['Artifact publish of a key file', { tool: 'Artifact', file_path: '/repo/tls.key' }, DENY],
  ['Artifact files map over normal files', { tool: 'Artifact', file_path: '/s/page.html', files: { 'app.js': '/s/app.js' } }, ALLOW],
]

const CASES: readonly Case[] = [
  ...ENVIRONMENT_CASES,
  ...LOCAL_SETTINGS_CASES,
  ...TOOL_CREDENTIAL_CASES,
  ...CLOUD_CASES,
  ...DOTNET_CASES,
  ...NAMED_SECRET_CASES,
  ...KEY_CASES,
  ...SHELL_SPELLING_CASES,
  ...GLOB_CASES,
  ...EXISTENCE_TEST_CASES,
  ...GIT_MESSAGE_CASES,
  ...CODE_REFERENCE_CASES,
  ...PATH_FIELD_CASES,
]

describe('reachesSecret', () => {
  for (const [name, call, isReached] of CASES) {
    test(`${isReached ? 'denies' : 'allows'} the call when it is ${name}`, () => {
      expect(reachesSecret(call)).toEqual(isReached)
    })
  }
})
