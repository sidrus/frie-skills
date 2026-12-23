# Sources

No skill loads this file. It records where each practice in `frie-aspnet` comes from, so a rule can be checked against its source when it is questioned. A rule listed under Preferences is Brandon's own choice and needs no source.

## Checked against the page

Each of these was read on 2026-12-23 and supports the rule beside it.

| Rule | Source |
|---|---|
| `[LoggerMessage]` source generation | Microsoft, Logging source generation: https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/source-generation. CA1848, off by default: https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1848 |
| Traces and metrics through the OpenTelemetry packages, and a manual span from an `ActivitySource` | Microsoft, Observability with OpenTelemetry: https://learn.microsoft.com/en-us/dotnet/core/diagnostics/observability-with-otel. Npgsql, Tracing: https://www.npgsql.org/doc/diagnostics/tracing.html |
| Serilog exports through `Serilog.Sinks.OpenTelemetry` | Serilog: https://github.com/serilog/serilog/tree/main/src/Serilog.Sinks.OpenTelemetry |
| `IDbContextFactory<T>` under Blazor Server | Microsoft, Blazor with EF Core: https://learn.microsoft.com/en-us/aspnet/core/blazor/blazor-ef-core |
| An EF Core entity is a class and never a record | Microsoft, Records: https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/records and the language reference: https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/record. The second page adds that EF Core doesn't support updating with immutable entity types. |
| A generated key has a setter | Microsoft, Entity types with constructors: https://learn.microsoft.com/en-us/ef/core/modeling/constructors |
| An entity never overrides `Equals` | Microsoft, Identity resolution: https://learn.microsoft.com/en-us/ef/core/change-tracking/identity-resolution |
| `required` on a non-nullable property, a collection navigation that is never null, and a nullable reference navigation | Microsoft, Working with nullable reference types: https://learn.microsoft.com/en-us/ef/core/miscellaneous/nullable-reference-types. The page also allows a non-nullable navigation set to `null!`, which the `frie-dotnet` rule against `!` rules out. |
| A value object is a complex type, and an immutable record | Microsoft, Complex types: https://learn.microsoft.com/en-us/ef/core/modeling/complex-types |
| A read projects in SQL, and a result with no entity isn't tracked | Microsoft, Efficient querying: https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying and Tracking vs. no-tracking queries: https://learn.microsoft.com/en-us/ef/core/querying/tracking |
| Set-based writes through `ExecuteUpdateAsync` and `ExecuteDeleteAsync` | Microsoft, ExecuteUpdate and ExecuteDelete: https://learn.microsoft.com/en-us/ef/core/saving/execute-insert-update-delete |
| No EF in-memory provider or SQLite stand-in | Microsoft, Choosing a testing strategy: https://learn.microsoft.com/en-us/ef/core/testing/choosing-a-testing-strategy |
| `SqlState` and `ConstraintName` identify a constraint violation | Npgsql, PostgresException: https://www.npgsql.org/doc/api/Npgsql.PostgresException.html |
| The token goes through `CommandDefinition` | Dapper source: https://github.com/DapperLib/Dapper/blob/main/Dapper/CommandDefinition.cs |
| Scoped `.razor.css` files, with `::deep` for a child component | Microsoft, Blazor CSS isolation: https://learn.microsoft.com/en-us/aspnet/core/blazor/components/css-isolation |
| A child with a different interactive render mode is a runtime error | Microsoft, Blazor render modes: https://learn.microsoft.com/en-us/aspnet/core/blazor/components/render-modes. The page doesn't document what repeating the same mode does. |
| `TypedResults` with a `Results<...>` return type | Microsoft, Minimal API responses: https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/responses |

## Partly supported

| Rule | Source and gap |
|---|---|
| The `DbContext` is the repository and the unit of work | Microsoft, DbContext: https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.dbcontext. The page calls the context a combination of both patterns. It doesn't call `DbSet<T>` a repository. |
| Never `new HttpClient(...)` | Microsoft, HttpClient guidelines: https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines. The page gives a long-lived client with `PooledConnectionLifetime` as an equal option. |
| Each context keeps its migrations history table in its own schema | Microsoft, Custom migrations history table: https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/history-table. The page covers the table and not `HasDefaultSchema`. |
## Preferences

- Serilog as the logging framework.
- One `*Log.cs` per feature.
- Three type categories, with a data entity for every table and both directions of a mapping in one file.
- `extension(T)` blocks for mapping and registration.
- The Blazor folder layout.
- The styling order in Blazor.
