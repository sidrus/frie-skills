# PostgreSQL

## Version

`SELECT version();` identifies the engine and version.

## Prepare the tables

Run `VACUUM (ANALYZE)` on every table the target reads or writes, outside a transaction block, at two points:

- **Before a baseline.** Capture the plan first. When the plan changes, report the outdated statistics or visibility map as a finding, because the original plan was partly their effect.
- **After applying a candidate and before measuring it.** An index-only scan visits the heap for every page whose visibility bit isn't set. An index on an expression and a `CREATE STATISTICS` object don't have statistics until `ANALYZE` runs.

## Measure

Run each parameter set in a new `psql` session. A prepared statement lasts until its session ends, and PL/pgSQL prepares each statement the first time it runs in a session, so a new session clears the target's cached plans.

- **A query:** each run is `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) <query>`. `TIMING OFF` removes the per-node clock overhead and still measures the whole statement. Wrap a data-modifying statement in `BEGIN;` and `ROLLBACK;`, because `ANALYZE` executes it, and run `VACUUM` on the tables it writes after each run, because the rolled-back rows raise the reads of the next one.
- **A function or procedure:** time each call with `psql`'s `\timing`. For reads and plans, extract each statement in its body, `PREPARE` it with the body's variables as parameters, and run it with `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE`. Literal values would hide the generic plan.

Record per run:

- **Reads:** `shared hit` plus `read` on the top node's `Buffers` line, which includes its child nodes. Use the sum because a hit is a read that was avoided, so the split depends on what is cached and the total doesn't. PostgreSQL counts only its own buffer cache, so a `read` may still come from the operating system's cache. When the statement fires a trigger, including a foreign key's cascade or check, or returns large out-of-line values, use the statistics views below, because the `Buffers` line leaves those reads out.
- **Elapsed time:** `Execution Time` for a query, and the `\timing` result for a call.

With the default `plan_cache_mode` of `auto`, a prepared statement uses custom plans for its first five executions and may switch to a generic plan after them. That includes the statements inside a PL/pgSQL function. For a function, a procedure, or a query the application prepares, measure each parameter set as two series, each in its own session:

- **Custom:** `SET plan_cache_mode = force_custom_plan;`, then one unrecorded run and five recorded runs.
- **Reused:** the default mode, with five unrecorded runs and then five recorded runs. A pooled connection sees these times. Record the set as its own parameter set, `<set> (reused)`.

A plan that changes shape between the two series is evidence for the parameter-sensitive entry. `plan_cache_mode` is only for measuring and is never a candidate.

### Reads from the statistics views

Run this before and after the statement, in the same session and outside its transaction, and subtract. It needs PostgreSQL 15 or later and no other activity on the database. Run the statement itself rather than its `EXPLAIN`, with its output sent to `/dev/null`.

```sql
SELECT pg_stat_force_next_flush();
SELECT sum(coalesce(heap_blks_read, 0) + coalesce(heap_blks_hit, 0)
         + coalesce(idx_blks_read, 0) + coalesce(idx_blks_hit, 0)
         + coalesce(toast_blks_read, 0) + coalesce(toast_blks_hit, 0)
         + coalesce(tidx_blks_read, 0) + coalesce(tidx_blks_hit, 0))
FROM pg_statio_user_tables;
```

## Read the plan

Capture the plan of one run with `EXPLAIN (ANALYZE, BUFFERS)`, which adds per-node timing. Cite a node by its type, its relation or index, and its position in the plan tree.

For the baseline's top three, rank nodes by the time they spend themselves. A node's total is its `actual time` multiplied by `loops`, and below a `Gather` or `Gather Merge` it is also divided by the launched workers plus one, because they run at once. Subtract the totals of its child nodes, because a node's time includes theirs. Rank a `Trigger` line by its `time`. A trigger's own plan isn't shown.

Compare each node's estimated `rows` with its actual `rows` as printed. Both are per loop, so don't multiply either by `loops`. A gap under a `Limit` is a display effect, not an estimation error.

## Derive parameter sets

For each parameter, read `pg_stats` for the column it filters. Run `ANALYZE <table>` first when the row is missing.

- **Typical:** a value from `histogram_bounds`, near the middle, so it has an average frequency. A column with few distinct values has no `histogram_bounds`, so use the middle value of `most_common_vals`.
- **Skewed:** the first value of `most_common_vals`, which `most_common_freqs` shows is the most frequent.
- **Empty:** a value of the column's type that `SELECT count(*)` confirms matches no rows.

`histogram_bounds` and `most_common_vals` are `anyarray`, so cast before subscripting: `(most_common_vals::text::text[])[1]`.

With several parameters, the skewed set combines each parameter's skewed value: the most frequent value for an equality parameter, and the bound that matches the most rows for a range parameter.

## Diff results

`EXCEPT` removes duplicate rows, so it misses a changed duplicate count. Compare captured output instead.

- Capture each parameter set's result to a file with `psql` in unaligned mode, with a fixed field separator, the footer turned off, and `\pset null '<NULL>'`, because the default prints NULL and an empty string the same way.
- When the target has no `ORDER BY`, sort the rows before comparing, because row order isn't part of its result.
- When its `ORDER BY` can tie, append a unique column to it in both captures, for the diff only, because an index can change the order of tied rows. When the target is a function or view, sort the rows instead.
- Compare with `diff`. Any difference fails the candidate.

## Catalog

| Entry | Plan evidence | Candidate |
|---|---|---|
| Unindexed foreign key | In a join, a `Seq Scan` of the referencing table on the foreign key column. In a cascade, a `Trigger for constraint` line with a high `time`. In both, no index starts with that column. PostgreSQL doesn't index the referencing columns automatically. | An index on the foreign key columns. |
| Heap visits on a covered read | An `Index Scan` or `Bitmap Heap Scan` that fetches heap rows only for columns the index could hold. | An index with `INCLUDE` for those columns, so an index-only scan can serve the query. A high `Heap Fetches` afterward means the table needs `VACUUM`. |
| Filter after a scan | A `Seq Scan` or `Index Scan` with a high `Rows Removed by Filter`, on a predicate no index serves. | An index on the predicate's columns, or a partial index when the predicate is a constant condition. |
| Non-sargable predicate | A predicate that applies a function or an expression to a column, so the plan filters instead of using an index on that column. An index only serves a clause whose left side is the exact column or expression it was built on. | Rewrite so the column stands alone, or an index on the expression. |
| Pattern prefix | `LIKE 'prefix%'` in a `Filter` on an indexed column, in a database whose collation isn't `C`. | An index with `text_pattern_ops`, or `varchar_pattern_ops` for `varchar`. |
| Type mismatch | A `Filter` or join condition that casts the column to compare it with a value of another type. A cast inside an `Index Cond` is harmless, and so is the `::text` that PostgreSQL prints on every `varchar` comparison. | Rewrite so the value has the column's type. |
| Cardinality misestimate | Estimated and actual rows differ by a factor of 10 or more on a node that drives a join choice. | Extended statistics on correlated columns. Create one kind at a time, starting with `dependencies` for equality predicates, because an `mcv` list that lacks the value can keep `dependencies` from being used. |
| Spill | A `Sort` that reports an on-disk method, a `HashAggregate` with `Disk Usage`, or temp blocks on a `Hash` or `Sort` node's `Buffers` line. | An index that delivers the required order, or a rewrite that filters rows before the sort or hash. |
| Parameter-sensitive plan | The plans for two parameter sets differ in shape, or between a set's custom and reused series, and one plan is much slower for another set. | An index that makes one shape good for every set, or a rewrite into branches whose plans don't depend on the value. |
| Repeated subquery | A `SubPlan` whose `loops` is close to the outer row count and whose reads dominate the plan. | Rewrite as a join to a grouped subquery. |
| Deep offset | A `Limit` over a scan that returns far more rows than the `Limit` does, because of `OFFSET`. | Rewrite as a range on the sort key. It changes the query's parameters, so the application must pass the last key. |

## Scripts

- `CREATE INDEX CONCURRENTLY` and `DROP INDEX CONCURRENTLY` can't run inside a transaction block. Against the local database, write plain `CREATE INDEX` and `DROP INDEX`, unless the repo's migrations use `CONCURRENTLY`, and then follow the migration tool's rule for statements outside a transaction.
- A revert that restores a function or procedure uses the definition the tester captured with `pg_get_functiondef` before the forward change. For a view, `pg_get_viewdef` returns only the query, so add `CREATE OR REPLACE VIEW <name> AS` before it.
