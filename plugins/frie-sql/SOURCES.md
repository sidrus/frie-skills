# Sources

No skill loads this file. It records where each fact in `frie-sql` comes from, so a rule can be checked against its source when it is questioned. A rule listed under Preferences is Brandon's own choice and needs no source.

## Checked against the page

Each of these was read on 2026-12-17, or on 2026-12-24 where the row says so, and supports the rule beside it.

### SQL Server

| Rule | Source |
|---|---|
| Logical reads are pages read from the data cache, reported per table, in the messages output | https://learn.microsoft.com/en-us/sql/t-sql/statements/set-statistics-io-transact-sql |
| `SET STATISTICS TIME` reports CPU and elapsed time for parse, compile, and execution | https://learn.microsoft.com/en-us/sql/t-sql/statements/set-statistics-time-transact-sql |
| `SET STATISTICS XML` executes and returns the actual plan, and `SET SHOWPLAN_XML` returns the estimated plan without executing | https://learn.microsoft.com/en-us/sql/t-sql/statements/set-statistics-xml-transact-sql |
| `sp_recompile` drops a module's cached plan, and given a table or view, the plans of every module that references it | https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-recompile-transact-sql |
| `DBCC FREEPROCCACHE` with a plan handle removes one plan, and without one clears the cache | https://learn.microsoft.com/sql/t-sql/database-console-commands/dbcc-freeproccache-transact-sql |
| `OPTION (RECOMPILE)` compiles a temporary plan for the statement | https://learn.microsoft.com/sql/t-sql/queries/hints-transact-sql-query |
| Key Lookup and RID Lookup are bookmark lookups, and a covering index can remove a frequent Key Lookup | https://learn.microsoft.com/sql/relational-databases/showplan-logical-and-physical-operators-reference |
| The `MissingIndexes` plan element | https://learn.microsoft.com/sql/relational-databases/indexes/tune-nonclustered-missing-index-suggestions |
| Functions, conversions, and leading wildcards make a predicate non-sargable, and `CONVERT_IMPLICIT` appears in actual plans | https://learn.microsoft.com/sql/relational-databases/post-migration-validation-and-optimization-guide |
| Histogram columns, and `sys.dm_db_stats_histogram` with its `sql_variant` key | https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-objects/sys-dm-db-stats-histogram-transact-sql |
| A foreign key doesn't create an index | https://learn.microsoft.com/sql/relational-databases/tables/primary-and-foreign-key-constraints |
| Parameter sniffing, and Parameter Sensitive Plan optimization from SQL Server 2022 | https://learn.microsoft.com/sql/relational-databases/performance/parameter-sensitive-plan-optimization |
| `ONLINE = ON` applies only to dropping a clustered index | https://learn.microsoft.com/sql/t-sql/statements/drop-index-transact-sql |
| `INCLUDE` columns and covering indexes | https://learn.microsoft.com/sql/relational-databases/indexes/create-indexes-with-included-columns |
| `EXCEPT` returns distinct rows and treats NULLs as equal | https://learn.microsoft.com/sql/t-sql/language-elements/set-operators-except-and-intersect-transact-sql |

### PostgreSQL

| Rule | Source |
|---|---|
| `EXPLAIN` with `BUFFERS` reports hit and read blocks including child nodes, `ANALYZE` executes the statement, and `TIMING OFF` still measures the whole statement | https://www.postgresql.org/docs/current/sql-explain.html |
| `actual time` and `rows` are per loop so that they compare with the estimates, a node's time includes its child nodes, time summed over parallel workers isn't elapsed time, and `AFTER` trigger time is shown separately (2026-12-24) | https://www.postgresql.org/docs/current/using-explain.html |
| Buffer counts exclude the operating system's page cache | https://www.postgresql.org/docs/current/monitoring-stats.html |
| Custom plans for five executions, then possibly a generic plan, including PL/pgSQL statements | https://www.postgresql.org/docs/current/sql-prepare.html and https://www.postgresql.org/docs/current/runtime-config-query.html |
| A prepared statement lasts until its session ends, and PL/pgSQL prepares statements per session | https://www.postgresql.org/docs/current/sql-deallocate.html and https://www.postgresql.org/docs/current/plpgsql-implementation.html |
| `pg_stats` columns | https://www.postgresql.org/docs/current/view-pg-stats.html |
| A foreign key doesn't index the referencing columns | https://www.postgresql.org/docs/current/ddl-constraints.html |
| `INCLUDE` and index-only scans | https://www.postgresql.org/docs/current/indexes-index-only-scans.html |
| An index serves a clause only on the column or expression it was built on | https://www.postgresql.org/docs/current/indexes-intro.html and https://www.postgresql.org/docs/current/indexes-expressional.html |
| An index-only scan visits the heap when the page's visibility bit isn't set (2026-12-24) | https://www.postgresql.org/docs/current/indexes-index-only-scans.html |
| A new expression index needs `ANALYZE` before it has statistics (2026-12-24) | https://www.postgresql.org/docs/current/sql-createindex.html |
| `text_pattern_ops` and `varchar_pattern_ops` serve `LIKE` outside the `C` locale (2026-12-24) | https://www.postgresql.org/docs/current/indexes-opclass.html |
| `EXPLAIN` leaves out-of-line values unread unless `SERIALIZE` is set (2026-12-24) | https://www.postgresql.org/docs/current/sql-explain.html |
| Partial indexes | https://www.postgresql.org/docs/current/indexes-partial.html |
| `CONCURRENTLY` can't run in a transaction block | https://www.postgresql.org/docs/current/sql-createindex.html and https://www.postgresql.org/docs/current/sql-dropindex.html |
| `EXCEPT` removes duplicates | https://www.postgresql.org/docs/current/sql-select.html |
| `pg_get_functiondef` returns a complete `CREATE OR REPLACE` statement | https://www.postgresql.org/docs/current/functions-info.html |
| `psql` unaligned mode, field separator, footer, and `\timing` | https://www.postgresql.org/docs/current/app-psql.html |

### Claude Code

| Rule | Source |
|---|---|
| Plugin agent frontmatter, including `tools`, `model: inherit`, and `isolation` | https://code.claude.com/docs/en/plugins/components.md |
| A parent resumes a finished subagent with `SendMessage`, and a running subagent messaging its parent isn't documented | https://code.claude.com/docs/en/sub-agents.md |
| `disable-model-invocation`, `argument-hint`, and `$ARGUMENTS` | https://code.claude.com/docs/en/skills.md |

## Partly supported

| Rule | Source and gap |
|---|---|
| `ActualRows` on `RunTimeCountersPerThread` | Shown only in a sample at https://learn.microsoft.com/azure/azure-sql/database/hyperscale-performance-diagnostics. The full definition is in the showplan XSD that ships with SQL Server. |
| The last `SQL Server Execution Times` block covers the whole `EXEC` of a procedure | Not stated on the `SET STATISTICS TIME` page. Observed on SQL Server 2022 on 2026-12-17, where a procedure with one statement printed a block for that statement and a later, larger block for the `EXEC`. The recipe reproduced the tuning run's baseline of 3,774 reads and 36 ms. |
| Spill warnings on `Sort` and `Hash Match` | Learn documents the warning icon and the Sort Warnings event, not the showplan element name. |
| `CREATE STATISTICS` for correlated columns | https://www.postgresql.org/docs/current/sql-createstatistics.html defines multivariate statistics, only its examples mention correlated conditions, and it runs `ANALYZE` in the examples without stating that it is required. The PostgreSQL run below covers both the `ANALYZE` and the choice of kind. |
| Shared hit plus read as PostgreSQL's reads metric | The docs define a hit as a read that was avoided, and don't state that the total is stable across cache states. In the PostgreSQL run below, it was 27,426 cold and warm. |

## Observed on PostgreSQL

Measured on PostgreSQL 16.16 on 2026-12-24, with 1.5 million orders, 4 million order lines, default settings, and autovacuum off. The run followed the PostgreSQL reference by hand, without the tester agents or a migration tool. No other version was tested.

| Rule | Observation |
|---|---|
| The `Buffers` line leaves out a cascade's reads, and the statistics views include them | A cascading delete without an index on the foreign key took 569 to 863 ms and reported 16 reads. The views showed 76,463. With the index they showed 48. |
| The statistics views agree with `EXPLAIN` on a query without triggers or out-of-line values | Both reported 27,426 reads. |
| Out-of-line values | A query that returned 2,000 of them reported 13 reads in `EXPLAIN` and 9,346 in the views. |
| `VACUUM` before measuring an `INCLUDE` index | After an update of 5% of the rows, the index-only scan took 29,430 reads, and 1,210 after `VACUUM`. |
| `VACUUM` between rolled-back writes | Six runs of one update rose from 552,182 to 695,683 reads. With `VACUUM` after each run they stayed at 552,179. |
| Custom and reused series | One function had a median of 224 ms on custom plans and 328 ms from its sixth call. |
| `dependencies` before the other statistics kinds | For 200 actual rows, the estimate was 5 with the default kinds, `mcv`, or `ndistinct`, and 234 with `dependencies` alone. The default kinds gave 242 with a statistics target of 500, so the cause is likely an `mcv` list that lacked the value. |
| Tied rows change order | `ORDER BY created_at LIMIT 5` returned the same rows in another order after an index was dropped. |
| Catalog candidates for repeated subqueries, deep offsets, and pattern prefixes | Reads fell from 180,015 to 27,115, from 2,736 to 4, and from 27,158 to 13. |

## Preferences

- One round of at most three hypotheses, then stop.
- One warm-up run and five recorded runs, with the median, and on PostgreSQL a second series of five after five unrecorded runs for a prepared target. The noise floor is the larger of the max-minus-min spread and 10% of the median, measured by each tester right before its candidate.
- One change per hypothesis, with combinations left to the next round.
- The goal applies to the typical parameter set, and the other sets only need to avoid regressing.
- A cardinality misestimate starts at a factor of 10.
- No query hints, forced plans, or server or session settings as candidates.
- Result sets compared as captured output rather than with `EXCEPT`.
