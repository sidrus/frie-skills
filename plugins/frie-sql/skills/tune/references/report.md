# Report

The report has two parts. Write the details to `tune-report.md` in the session scratchpad first, then show the summary. Show the details only when the user asks.

The goal set is the typical parameter set, or the first set in a parameter-sets file. A noise-floor status is exactly one of `improved`, `unchanged`, or `regressed`, as the tester defines them.

A candidate meets the goal when, on the goal set, its reads and its median elapsed time both fall by at least the goal percentage and its status is `improved`. It also needs no regressed set, an identical result diff, no failed tests, and a verified rollback.

## Summary

At most ten lines:

1. One sentence that says which candidates meet the goal, or that none does.
2. One table, one row per hypothesis:

   | Hypothesis | Goal set reads | Goal set time | Checks |
   |---|---|---|---|
   | h1: index on order_lines(order_id) | −74% | −62% | all pass |

   The checks cell says `all pass`, or lists only what failed: a regressed set, a result diff, failed tests, or an unverified rollback.
3. One sentence for the next step: the candidate to look at, or the first next-round hypothesis when none meets the goal.
4. The path of the details file.

Don't recommend a winner. Choosing one is the user's call.

## Details

Fill every cell. A tester that failed a step still gets a row, with the failure in its cell.

### Baseline

- The target, the engine and version, the goal, and the goal set.
- The verified connection's host, and the variable or config key it came from.
- The artifact form and the test command, and whether each came from the repo's rules or from the user.
- Each parameter set, labeled `typical`, `skewed`, `empty`, or `given`.
- For each parameter set, logical reads, the median elapsed time, and the spread.
- The top three plan operators, with their cost.

### Candidates

| Hypothesis | Plan evidence | Goal set reads before → after | Goal set median ms before → after | Regressed sets | Result diff | Tests | Rollback verified | Files |
|---|---|---|---|---|---|---|---|---|
| h1: … (`off-catalog` when it is) | node before → node after | … | … | none, or each set | identical, or the counts | passed/failed, or `not run` | yes, or the failed step | worktree path and files |

Each hypothesis's per-set breakdown, where before is the tester's own baseline and the noise-floor cell shows baseline median ± noise floor → candidate median:

| Hypothesis | Parameter set | Reads before → after | Median ms before → after | Noise floor |
|---|---|---|---|---|
| h1 | typical | … | … | improved: 34.1 ± 1.3 → 12.5 |

### Goal

Which candidates meet the goal, and for each one that doesn't, the condition it misses. When none meets it, what the plans now show and up to three hypotheses for a next round, each with its plan evidence.

### Worktrees

Each tester's worktree path and branch. The worktrees sit under the repo's `.claude/worktrees/`, so the main tree shows that folder as untracked. Give the commands that remove a worktree and its branch, `git worktree remove <path>` and `git branch -D <branch>`, and don't run them.
