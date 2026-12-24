---
name: tune
description: Benchmark-driven tuning loop for one SQL Server or PostgreSQL query, procedure, function, or view against a local database. Measures a baseline, tests up to three plan-backed hypotheses one at a time in isolated worktrees, and reports reads, timings, result-set diffs, tests, and rollback checks.
disable-model-invocation: true
argument-hint: <target> [goal-percent] [parameter-sets-file]
---

# Tune

Tune `$ARGUMENTS`. The first argument is the target: a procedure, function, or view name, or a file that holds the query. When it's missing, ask for it, and never pick one. The second is the goal, a percentage reduction in logical reads and elapsed time on the goal set, and it defaults to 30. The goal set is the typical parameter set, or the first set in a parameter-sets file. The third is an optional file of parameter sets that replaces the derived ones.

## Rules

- Run SQL only against the connection the preflight verified as local. Never connect to another host, and never pass a password, token, or connection string with a secret in it into a prompt, a file, or the report. Refer to the connection by the environment variable or config key that holds it.
- Never commit, push, create a work item, or change any environment other than the local database.
- Never edit a file in the main working tree. Testers work in worktrees, and when one can't get a worktree it writes only new files and never edits a file the snapshot lists.
- Report a failed check plainly, with its output. Never work around it.
- Stop and ask before anything outside these steps.

## 1. Preflight

Do these in order, and stop at the first one that fails.

1. **Load the layers.** Invoke `frie-core:engineering-patterns`, then `frie-enterprise:standards`. The enterprise skill's Performance section ranks index, then cache, then denormalize, and hypotheses follow that ranking.
2. **Find the connection.** Read it from the repo's `AGENTS.md` or `CLAUDE.md`, then from the repo's own config, such as a compose file or a development settings file. If neither gives one, ask.
3. **Verify it is local.** The host is `localhost`, `127.0.0.1`, `::1`, or a local socket, and when a port is published by a container, `docker ps` lists that container. Anything else stops the run.
4. **Identify the engine** with the engine's version query, and read the matching reference in full: `references/sqlserver.md` or `references/postgresql.md`.
5. **Find the target.** Confirm the object exists, or that the query file parses, and record where its source lives in the repo: a migration, a standalone SQL file, inline SQL in application code, or an ORM query.
6. **Decide the artifact form.** Read the repo's `AGENTS.md` and `CLAUDE.md` for how schema changes ship, and look for a migration tool's folder as supporting evidence. The forms are a migration in the repo's tool, a plain `forward.sql` and `revert.sql` pair, and, for a rewrite of application code, a proposed diff. When the rules don't settle it, ask before the baseline, and offer to record the answer in `AGENTS.md`.
7. **Find the test command** the same way. When it's missing, ask, and offer to record it. If the user declines, the tests column shows `not run`.
8. **Check the migration command's target.** When the form is a migration, confirm the tool's configured connection is the verified local one.
9. **Snapshot the working tree.** Write `git diff HEAD --binary` to `uncommitted.patch` and `git ls-files --others --exclude-standard` to `untracked.txt` in the session scratchpad. Testers apply these to their worktrees, so each starts from the same files the database reflects.

## 2. Baseline

1. **Derive the parameter sets,** unless a file was given. For each parameter, read the statistics of the column it filters, as the engine reference describes, and pick three values: a typical one, the most skewed one, and one that matches no rows.
2. **Measure.** Prepare the tables when the engine reference describes it. For each parameter set, clear the target's cached plan, run once unrecorded, then run five recorded times, per the engine reference. Record logical reads and elapsed time for each run.
3. **Compute the spread.** For each parameter set, the median elapsed time and the spread, which is the maximum minus the minimum of the five recorded runs. This baseline is for the summary and for forming hypotheses. Each tester measures its own baseline right before its candidate and judges the noise floor against that, because timings drift over the minutes between testers.
4. **Capture the plan** of one recorded run per parameter set, and record the three operators with the highest cost.
5. **Capture the results.** For each parameter set, write the result to a file in the scratchpad, per the engine reference's result-diff section.

Show the parameter sets, the top three operators, and the spread in the baseline summary, then continue.

## 3. Hypotheses

Form at most three. Each one matches an entry in the engine reference's catalog and cites the plan node that shows it. When fewer than three entries match, add freeform hypotheses until there are three, label each `off-catalog`, and give its plan node the same way. Order them by the enterprise ranking, so an index comes before a rewrite.

Each hypothesis is one change: one index, one statistics change, one constraint, or one rewrite. That way its result shows what that change did. When the plan shows two problems, they are two hypotheses, and testing them together belongs in the next-round proposal.

A hypothesis may add or change an index, statistics, or a constraint, or rewrite the query, procedure, function, or view. It never drops or alters a column, deletes data, adds a query hint, forces a plan, or changes a server or session setting.

## 4. Test each hypothesis

Run one `frie-sql:hypothesis-tester` agent per hypothesis, one at a time. Its definition gives each one a worktree. Start the next only after the previous one returns and has confirmed the database is back at the baseline. Give each tester:

- the hypothesis, its plan evidence, and its folder name, `h1`, `h2`, or `h3`
- the engine reference's path, the target, and where its source lives
- the connection's environment variable or config key, never its value
- the artifact form, the migration command when there is one, and the test command
- the scratchpad paths of `uncommitted.patch`, `untracked.txt`, the parameter sets, and the baseline result files

When a tester returns a request for a web page, fetch it, then resume that tester with the answer.

If a tester reports that the database is not back at the baseline, stop the run and report it.

## 5. Report

Write the details file from `references/report.md`, then show only the summary it describes. Show the details when the user asks for them.

When no candidate meets the goal, the details end with what the plans now show and the hypotheses the next round would test. Stop there, and don't start another round.
