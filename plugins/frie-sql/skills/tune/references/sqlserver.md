# SQL Server

## Version

`SELECT @@VERSION;` identifies the engine and version. Parameter Sensitive Plan optimization exists from SQL Server 2022 at compatibility level 160, and it can keep several cached plans for one parameterized statement.

## Measure

Run each measurement in its own batch with `SET STATISTICS IO ON` and `SET STATISTICS TIME ON`. Both print to the messages output, not the result set.

- **Logical reads** are pages read from the data cache, reported per table. Sum them across tables for the run's total. Physical and read-ahead reads depend on what is cached, so they aren't compared.
- **Elapsed time** is the `elapsed time` under the last `SQL Server Execution Times` block. For a procedure, that block covers the whole `EXEC`, and the blocks before it cover its statements, so summing them counts each statement twice.

Clear the target's cached plan before each parameter set:

- A procedure, function, or trigger: `EXEC sp_recompile N'<schema>.<name>';`. Given a table or view, it marks every module that references it.
- An ad hoc query: find its `plan_handle` in `sys.dm_exec_query_stats` joined to `sys.dm_exec_sql_text`, then `DBCC FREEPROCCACHE (<plan_handle>);`. Never run `DBCC FREEPROCCACHE` without a handle, because that clears the whole cache.

Never add `OPTION (RECOMPILE)` to measure, because it changes the statement being measured.

### Recipe

Use this script for every measurement, so the baseline and each candidate are measured the same way. Set `SQLCMD` to the repo's `sqlcmd` invocation, either `sqlcmd` with its connection options or the repo's wrapper, and `TARGET` to the procedure. For an ad hoc query, replace the `sp_recompile` line with the plan-handle removal above.

```bash
SQLCMD=(sqlcmd -S localhost,1433 -d shop -C -b)
TARGET='shop.customer_open_orders'

run_once() {
    "${SQLCMD[@]}" -Q "SET STATISTICS IO, TIME ON; $1" </dev/null | awk '
        /^Table / { for (i = 1; i < NF; i++) if ($i == "logical" && $(i + 1) ~ /^reads/) { value = $(i + 2); gsub(",", "", value); reads += value } }
        timing && /elapsed time =/ { elapsed = $0; sub(/.*elapsed time = /, "", elapsed); sub(/ ms.*/, "", elapsed) }
        { timing = /SQL Server Execution Times/ }
        END { print reads, elapsed }'
}

measure_set() {
    "${SQLCMD[@]}" -Q "EXEC sp_recompile N'$TARGET';" </dev/null >/dev/null
    run_once "$1" >/dev/null
    for _ in 1 2 3 4 5; do run_once "$1"; done | sort -n -k 2 | awk '
        { reads[NR] = $1; elapsed[NR] = $2 }
        END { print "reads", reads[3], "median_ms", elapsed[3], "spread_ms", elapsed[5] - elapsed[1] }'
}

measure_set "EXEC $TARGET @customer_id = 8479, @since = '2025-12-01';"
```

- Every `sqlcmd` call takes `</dev/null` or an explicit script. Without it, a `sqlcmd` that runs through `docker exec -i` reads the loop's standard input and ends the loop after one set.
- Apply a script with `-i <file>`, or with one `< <file>` redirect when the repo's wrapper runs `sqlcmd` in a container. Never redirect standard input twice, because only the last redirect takes effect.
- Capture each set's plan after its recorded runs, with `sp_recompile` first so the plan is compiled for that set: `"${SQLCMD[@]}" -y 0 -Q "SET STATISTICS XML ON; <statement>" </dev/null > plan-<set>.xml`. `-y 0` can't be combined with `-h` or `-W`.

## Read the plan

Capture the actual plan in a separate run after the recorded runs, with `SET STATISTICS XML ON`. It executes the statement and returns the plan with run-time row counts. `SET SHOWPLAN_XML ON` returns the estimated plan without executing, so it is never the evidence for a hypothesis.

Cite a plan node by its operator, its object, and its `NodeId`. Rank operators by `EstimatedTotalSubtreeCost` for the baseline's top three. Compare a node's `EstimateRows` with the `ActualRows` its `RunTimeCountersPerThread` elements report, summed across threads.

## Derive parameter sets

For each parameter, find the statistics whose first column is the column it filters, through `sys.stats` and `sys.stats_columns`, then read `sys.dm_db_stats_histogram`. `range_high_key` is `sql_variant`, so cast it to the column's type.

- **Typical:** a `range_high_key` whose `equal_rows` is closest to the median `equal_rows`.
- **Skewed:** the `range_high_key` with the largest `equal_rows`.
- **Empty:** a value of the column's type that `SELECT COUNT(*)` confirms matches no rows.

With several parameters, the skewed set combines each parameter's skewed value: the most frequent value for an equality parameter, and the bound that matches the most rows for a range parameter.

When the column has no statistics, use `SELECT <column>, COUNT(*) ... GROUP BY <column>` on the local data and pick the same three.

## Diff results

`EXCEPT` and `INTERSECT` return distinct rows and treat two NULLs as equal, so they miss a changed duplicate count. Compare captured output instead.

- Capture each parameter set's result to a file with `sqlcmd`, with column headers, a fixed column separator, and trailing spaces trimmed. A procedure that returns several result sets captures all of them in order.
- When the target has no `ORDER BY`, sort the rows of each result set before comparing, because row order isn't part of its result.
- Compare with `diff`. Any difference fails the candidate.

## Catalog

| Entry | Plan evidence | Candidate |
|---|---|---|
| Unindexed foreign key | A scan of the referencing table on the foreign key column in a join or a cascade, and no index that starts with that column. SQL Server doesn't index a foreign key automatically. | A nonclustered index on the foreign key columns. |
| Lookup on a hot path | A `Key Lookup` or `RID Lookup` under a `Nested Loops`, with executions high relative to the table's rows. | Add the looked-up columns to an existing index with `INCLUDE`, or a new covering index. |
| Missing index suggestion | A `MissingIndexes` element in the plan. Treat it as a lead, and check `sys.indexes` for an existing index it overlaps before proposing one. | The suggested index, merged into an overlapping index when one exists. |
| Non-sargable predicate | A scan whose predicate applies a function, `CAST`, `CONVERT`, `ISNULL`, `COALESCE`, or arithmetic to a column, or a `LIKE` with a leading wildcard. | Rewrite the predicate so the column stands alone. |
| Implicit conversion | A `CONVERT_IMPLICIT` warning on a column in a predicate or join. | Rewrite so the parameter or literal has the column's type. |
| Cardinality misestimate | `ActualRows` and `EstimateRows` differ by a factor of 10 or more on a node that drives a join choice or a memory grant. | Update or create the statistics on the predicate's columns. |
| Spill | A spill warning on a `Sort` or `Hash Match`. | An index that delivers the required order, or a rewrite that filters rows before the sort or hash. |
| Parameter-sensitive plan | The plans for two parameter sets differ in shape, and the plan compiled for one is much slower for the other. | An index that makes one shape good for every set, or a rewrite into branches whose plans don't depend on the value. |

## Revert scripts

- `DROP INDEX` with `ONLINE = ON` is valid only for a clustered index on a table, so a revert that drops a nonclustered index never specifies it.
- A revert that restores a module uses the definition the tester captured from `sys.sql_modules` before the forward change.
