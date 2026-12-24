# frie-skills

Brandon Frie's Claude Code marketplace, `frie`. Each language, domain, or framework is its own plugin, so a machine installs only the standards it needs.

## Plugins

| Plugin | Skills | Hook | Depends on |
|---|---|---|---|
| `frie-core` | `engineering-patterns`: language-neutral rules for design, architecture, testing, comments, and suppressions. `writing-style-guide`: prose style for docs, code comments, commit messages, and chat | `engineering-gate.ts` denies an Edit or Write to a source code file until the same agent has invoked `engineering-patterns` since its last compaction or `/clear`. `spelling.ts` adds a reminder to the context after an edit that adds a likely British spelling, and never blocks | |
| `frie-enterprise` | `standards`: the domain practices for services and business applications, covering layering, data access, performance, observability, and integration testing | | `frie-core` |
| `frie-gamedev` | `standards`: the domain practices for games and mods, covering simulation ticks, determinism, engine entry points, authority, and engine-hosted testing | `standards-gate.ts` denies an Edit or Write to a `.cs` or `.gd` file under a folder that holds a `project.godot` until the same agent has invoked the skill | `frie-core` |
| `frie-dotnet` | `standards`: how C# and .NET express the core rules | `standards-gate.ts` denies an Edit or Write to a `.cs` or `.razor` file until the same agent has read the matching references in full since its last compaction or `/clear` | `frie-core` |
| `frie-aspnet` | `standards`: hosting, layering, EF Core and Dapper data access, and Blazor for .NET services and apps | `standards-gate.ts` denies an Edit or Write to a `.cs`, `.razor`, or `.razor.css` file until the same agent has invoked `frie-enterprise:standards` and read the matching references. It gates a `.cs` file only when its project, or another project in its solution, uses a web, worker, or Blazor SDK, ASP.NET Core, or the generic host. It allows every edit under a folder that holds a `project.godot` | `frie-dotnet`, `frie-enterprise` |
| `frie-python` | `standards`: how Python expresses the core rules | `standards-gate.ts` does the same for a `.py` file | `frie-core` |
| `frie-java` | `standards`: how Java expresses the core rules | `standards-gate.ts` does the same for a `.java` file or a Gradle build or settings file | `frie-core` |
| `frie-neoforge` | `standards`: NeoForge Minecraft mod conventions | `standards-gate.ts` does the same for a Java, JSON, TOML, or Gradle file in a project whose `gradle.properties` sets `neo_version`. It requires `frie-gamedev:standards` and the reference for that version | `frie-java`, `frie-gamedev` |
| `frie-typescript` | `standards`: how TypeScript and React express the core rules | `standards-gate.ts` does the same for a `.ts`, `.mts`, `.cts`, or `.tsx` file | `frie-core` |
| `frie-sql` | `tune`: a loop you start with `/frie-sql:tune <target> [goal-percent] [parameter-sets-file]`. It measures a SQL Server or PostgreSQL query against a local database, tests up to three plan-backed hypotheses one at a time in worktrees through its `hypothesis-tester` agent, and reports reads, timings, result-set diffs, tests, and rollback checks. It never commits, and it leaves the database at the baseline | | `frie-enterprise` |
| `secret-files-guard` | | A tool-call hook that denies a tool call that reaches a secrets file, and withholds output that holds a value from one. It denies the call when the hook fails. | |

The code skills compose by layer, and each states a rule once. Installing a plugin installs its dependencies.

| Layer | Plugins | Rules on |
|---|---|---|
| Core | `frie-core` | What holds in every language and every kind of software |
| Language | `frie-dotnet`, `frie-python`, `frie-java`, `frie-typescript` | Syntax, idiom, and tooling |
| Domain | `frie-enterprise`, `frie-gamedev` | Architecture, state, performance, verification, and operations for one kind of software |
| Framework | `frie-aspnet`, `frie-neoforge` | One framework's conventions, over a language and a domain |

A layer adds rules and never negates one from a layer under it. Where practice differs by domain, `frie-core` states the intent, ends the rule with a marker such as **(domain: state-change)**, and leaves the mechanism to the domain skill. Each domain skill answers every marker in its `Domain decisions` table, in a row that starts with the marker's key. A rule that a layer would have to negate gets narrowed in the file that states it.

`node .github/scripts/check-domain-decisions.mjs` fails when a domain skill's table is missing a key, repeats one, or has a key that `frie-core` does not mark.

A new language, domain, or framework is a new plugin whose `standards` skill invokes the layer under it and lists that layer's plugin in `dependencies`. Every plugin with standards has a `SOURCES.md` that no skill loads, which records the published source of each practice and lists the rules that are Brandon's own preference.

The hooks are hooks modules, which require Claude Code 2.1.330 or later. Anthropic documents the module API as early access, so it can change between releases, and CI tests both 2.1.330 and the latest release.

An installed plugin can't import a file from another plugin, so every plugin with a gate has its own copy of `hooks/gate.ts`. Change the copy in `frie-core`, copy it over the others, and CI fails if one differs. Every gate allows an edit under `/tmp`, a scratchpad, the Windows temp folder, or an installed dependency folder, and allows the edit when it can't read the transcript.

### secret-files-guard

The guard checks every tool call twice. Before the call runs, it denies one whose path, command, or glob matches one of these files. After the call runs, it withholds the output when the output holds a value from one of them.

| Kind | Files |
|---|---|
| Environment | `.env`, `.env.*` except the templates `.env.example`, `.env.sample`, `.env.template`, `.env.dist`, `.env.defaults`, and `.env.ctmpl`, `*.env`, `.envrc`, `/proc/*/environ` |
| Local settings | `*.local.json` |
| Tool credentials | `.npmrc`, `.pypirc`, `.netrc`, `_netrc`, `.git-credentials`, `.pgpass`, `.my.cnf`, `.vault-token`, `.claude/.credentials.json`, the GitHub CLI `hosts.yml` |
| Cloud and containers | `.aws/credentials`, `.kube/config`, `.docker/config.json`, `terraform.tfstate`, the gcloud and Azure CLI token files |
| .NET | UserSecrets folders, and `dotnet user-secrets list`, which prints them |
| Named secrets | `.json`, `.yaml`, `.yml`, `.toml`, `.properties`, and `.ini` files with `secret` in the name |
| Keys and certificates | Private SSH keys, `.pem`, `.p12`, `.pfx`, `.jks`, `.keystore`, `.key` |

How the input check decides:

- It reads the command of a `Bash`, `Monitor`, or `PowerShell` call, and every field of any tool whose name contains `path`, `file`, `dir`, or `uri`, including MCP tools and the `files` map of an `Artifact` publish.
- It strips quoting and expands brace groups and extended globs before matching, so `.e''nv`, `.{e,}nv`, and `.@(env)` are denied.
- It denies a glob that can match a secrets file, including one that starts with a wildcard, such as `?env` for `find -name`, and any glob after `shopt -s dotglob` or `GLOBIGNORE=`.
- It checks `.key` only in file paths, because in Bash text it matches code such as `row.key`.
- It parses a Bash command into programs and arguments, and ignores an argument that is text rather than a file to open. Those are a file test such as `[ -f .env ]`, the search pattern of `grep` or `rg`, an exclusion that `grep`, `rg`, `tar`, `rsync`, `du`, or Git reads, such as `--exclude='.env*'` or `-g '!.env'`, and a Git or GitHub CLI message. It checks every argument of a program when it finds an option it doesn't know, and the whole command when it can't parse it or can't tell what a variable holds.
- It reads a PowerShell command the same way, and checks the whole command when it has syntax that Bash reads differently, such as a backslash, a backtick, or a here-string.
- It ignores a heredoc that `cat` or `tee` writes only when every other program in the call is on a short list that can't run the file, such as `mkdir`, `ls`, and `git add`.
- It ignores a wildcard that the shell doesn't expand, which is one inside a quoted argument of a text tool such as `grep`, `sed`, `jq`, or `python -c`, or inside a heredoc that Python or Node reads or that goes to a file such as a `.py` or `.md`. It still checks every wildcard in Python or Node code that has a call that expands one or runs a command, such as `glob.glob('.e*')`, and every wildcard when the command starts another shell, such as `bash -c`, `eval`, or `ssh`.
- It follows a symlink in a file path field and denies the call when the target is a secrets file or can't be resolved.

How the output check decides:

- It finds the secrets files in the session's project root and up to three folders below it, skipping `.git`, `node_modules`, `bin`, `obj`, `dist`, `build`, `target`, `.venv`, and `venv`. It also finds them in the home folder and its `.ssh`, `.aws`, `.kube`, `.docker`, `.claude`, `.azure`, `.config/gcloud`, `.config/gh`, and `.microsoft/usersecrets` folders, and on Windows the matching folders under `AppData/Roaming`.
- From a JSON file it takes every string value. From any other file it takes the value of every `key=value` or `key: value` line and every other line whole. It also takes each `;`-separated part of a connection string.
- It matches only values of 8 or more characters that hold a letter and a digit, so a word such as `Development` or `docker-desktop` never blocks output.
- It skips a URL that is only a scheme, host, and port, such as `http://localhost:3000`, and a host with a port, such as `localhost,1433`.
- It skips a value that also appears in a non-secret file in the same folder whose name starts the same way, such as `.env.example` beside `.env` or `appsettings.json` beside `appsettings.Local.json`, because an allowed read already shows that value.
- It denies the call when it can't finish the check.

These still get past it:

- Output that encodes the value, such as `base64` or `rev`, from a command that builds the file name at run time or runs a script that an earlier call wrote.
- A secrets file more than three folders below the project root, under a skipped folder, or outside the project and home folders.
- A hard link to a secrets file.
- A secret with no digit, such as a passphrase of words and punctuation.
- A value that shares its line with other text, such as a `.netrc` or `.pgpass` password or a value followed by a comment.
- A glob over a credential folder, such as `cat ~/.aws/*`, when the output does not show a value the check knows.
- A glob that Ruby writes as `Dir['.e*']`, or a file name written with escapes, such as `$'\x2eenv'`, when the output doesn't show a value the check knows.
- A script that a command writes and then runs through a `PATH` it changed, when the output doesn't show a value the check knows.
- A brace sequence such as `.{e..e}nv`, an extended glob nested in another, or a single word with more than 256 brace expansions.

For Bash, the Claude Code sandbox's filesystem read-deny list blocks the read itself, so add the files to it.

A file attached with `@` in a prompt is read before any tool runs, so no tool-call hook sees it. Claude Code applies `Read` deny rules to `@` attachments on a best-effort basis, so add rules such as these to `~/.claude/settings.json`:

```json
"permissions": {
  "deny": ["Read(//**/.env)", "Read(//**/*.local.json)"]
}
```

A deny rule for `.env.*` also blocks `.env.example`, because an allow rule cannot override a deny rule.

## Install

In a Claude Code session:

```
/plugin marketplace add sidrus/frie-skills
/plugin install frie-aspnet@frie
/plugin install secret-files-guard@frie
```

Install the plugin for each language or framework the machine works in. A framework plugin brings its language and domain plugins with it, so `frie-aspnet` installs `frie-dotnet`, `frie-enterprise`, and `frie-core`. Skills install namespaced, so the .NET skill is invoked as `frie-dotnet:standards`.

## Test

```
node .github/scripts/check-domain-decisions.mjs
node .github/scripts/check-plugins.mjs
```

The second script validates every plugin and runs the tests of each one that has a `tests` folder. It also checks that the `gate.ts` copies match and that each plugin has the same description in `plugin.json` and `marketplace.json`. Run one plugin's tests with `claude plugin test plugins/<plugin>`.

## Evals

`plugins/frie-core/evals` holds one case for each of the five rules Brandon corrects most: no unrequested comments, American spelling, state-based tests, explicit absence, and docs as current state. Each case grades the file Claude writes with a regex, so the graders cost nothing, and the runs themselves use your plan's model usage. The cases write files, so grant the write tools:

```
claude plugin eval plugins/frie-core --allow-tools Write Edit
```

Each case runs three times with the plugin and three times without it, and the summary reports the difference. CI does not run the evals, because each run is a model call.

## Update

Bump `version` in the changed plugin's `.claude-plugin/plugin.json`, push, then on each machine:

```
/plugin marketplace update frie
```

## Add a skill

Put it in `plugins/<plugin>/skills/<name>/SKILL.md` and add `./skills/<name>` to the `skills` list in `plugins/<plugin>/.claude-plugin/plugin.json`.

## Add a plugin

Create `plugins/<plugin>/.claude-plugin/plugin.json` and add the plugin to `.claude-plugin/marketplace.json` with the same description. CI finds the plugin and its tests by folder.

A new domain plugin answers every domain marker in `plugins/frie-core/skills/engineering-patterns`, in a `Domain decisions` table in its `standards` skill. Add the plugin's folder name to `DOMAIN_PLUGINS` in `.github/scripts/check-domain-decisions.mjs`, and the script lists the keys it is missing.
