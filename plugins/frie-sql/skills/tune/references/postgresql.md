# PostgreSQL

## Version

`SELECT version();` identifies the engine and version.

## Measure

Run each parameter set in a new `psql` session. A prepared statement lasts until its session ends, and PL/pgSQL prepares each statement the first time it runs in a session, so a new session clears the target's cached plans.

- **A query:** each run is `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) <query>`. `TIMING OFF` removes the per-node clock overhead and still measures the whole statement. Wrap a data-modifying statement in `BEGIN;` and `ROLLBACK;`, because `ANALYZE` executes it.
- **A function or procedure:** time each call with `psql`'s `\timing`. For reads and plans, extract each statement in its body and run it as a query with the call's parameter values.

Record per run:

- **Reads:** `shared hit` plus `read` on the top node's `Buffers` line, which includes its child nodes. Use the sum because a hit is a read that was avoided, so the split depends on what is cached and the total doesn't. PostgreSQL counts only its own buffer cache, so a `read` may still come from the operating system's cache.
- **Elapsed time:** `Execution Time` for a query, and the `\timing` result for a call.

With the default `plan_cache_mode` of `auto`, a prepared statement uses custom plans for its first five executions and may switch to a generic plan after them. That includes the statements inside a PL/pgSQL function, so the sixth run of a call can use a different plan. A shape change between runs is evidence for the parameter-sensitive entry.

## Read the plan

Capture the plan of one run with `EXPLAIN (ANALYZE, BUFFERS)`, which adds per-node timing. Cite a node by its type, its relation or index, and its position in the plan tree. Rank nodes by their total `actual time`, which is the per-loop time multiplied by `loops`, for the baseline's top three.

Compare each node's estimated `rows` with its actual `rows` multiplied by `loops`. A gap under a `Limit` is a display effect, not an estimation error.

## Derive parameter sets

For each parameter, read `pg_stats` for the column it filters. Run `ANALYZE <table>` first when the row is missing.

- **Typical:** a value from `histogram_bounds`, near the middle, so it has an average frequency.
- **Skewed:** the first value of `most_common_vals`, which `most_common_freqs` shows is the most frequent.
- **Empty:** a value of the column's type that `SELECT count(*)` confirms matches no rows.

With several parameters, the skewed set combines each parameter's skewed value: the most frequent value for an equality parameter, and the bound that matches the most rows for a range parameter.

## Diff results

`EXCEPT` removes duplicate rows, so it misses a changed duplicate count. Compare captured output instead.

- Capture each parameter set's result to a file with `psql` in unaligned mode, with a fixed field separator and the footer turned off.
- When the target has no `ORDER BY`, sort the rows before comparing, because row order isn't part of its result.
- Compare with `diff`. Any difference fails the candidate.

## Catalog

| Entry | Plan evidence | Candidate |
|---|---|---|
| Unindexed foreign key | A `Seq Scan` of the referencing table on the foreign key column in a join or a cascade, and no index that starts with that column. PostgreSQL doesn't index the referencing columns automatically. | An index on the foreign key columns. |
| Heap visits on a covered read | An `Index Scan` or `Bitmap Heap Scan` that fetches heap rows only for columns the index could hold. | An index with `INCLUDE` for those columns, so an index-only scan can serve the query. |
| Filter after a scan | A `Seq Scan` or `Index Scan` with a high `Rows Removed by Filter`, on a predicate no index serves. | An index on the predicate's columns, or a partial index when the predicate is a constant condition. |
| Non-sargable predicate | A predicate that applies a function or an expression to a column, so the plan filters instead of using an index on that column. An index only serves a clause whose left side is the exact column or expression it was built on. | Rewrite so the column stands alone, or an index on the expression. |
| Type mismatch | A predicate or join that casts the column to compare it with a value of another type. | Rewrite so the value has the column's type. |
| Cardinality misestimate | Estimated and actual rows differ by a factor of 10 or more on a node that drives a join choice. | `ANALYZE` the table, or extended statistics with `CREATE STATISTICS` on correlated columns. |
| Spill | A `Sort` that reports an on-disk method, or temp blocks on a `Hash` or `Sort` node's `Buffers` line. | An index that delivers the required order, or a rewrite that filters rows before the sort or hash. |
| Parameter-sensitive plan | The plans for two parameter sets differ in shape, or a call's plan changes after its fifth run, and one plan is much slower for another set. | An index that makes one shape good for every set, or a rewrite into branches whose plans don't depend on the value. |

## Scripts

- `CREATE INDEX CONCURRENTLY` and `DROP INDEX CONCURRENTLY` can't run inside a transaction block. Against the local database, write plain `CREATE INDEX` and `DROP INDEX`, unless the repo's migrations use `CONCURRENTLY`, and then follow the migration tool's rule for statements outside a transaction.
- A revert that restores a function or procedure uses the definition the tester captured with `pg_get_functiondef` before the forward change.
