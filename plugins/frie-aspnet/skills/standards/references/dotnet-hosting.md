# .NET Hosting

These rules apply to code that runs under a `Microsoft.Extensions` host: an ASP.NET app, a worker, or a Blazor app.

## Options

Types that bind to `IOptions` are records.

## Logging

Every log call goes through `[LoggerMessage]` source generation, as `public static partial void X(this ILogger logger, ...)` extension methods in one `*Log.cs` static partial class per feature.

This is CA1848 **(tooling)** where the repo sets `dotnet_diagnostic.CA1848.severity = warning`. The rule is off by default, so everywhere else you apply it by hand.

## Observability

Serilog is the logging framework. It is registered as the `ILogger` provider, so the `[LoggerMessage]` calls flow through it, and it exports to OpenTelemetry through `Serilog.Sinks.OpenTelemetry`.

Traces and metrics are registered through `OpenTelemetry.Extensions.Hosting` and exported with `OpenTelemetry.Exporter.OpenTelemetryProtocol`. The instrumentation packages are `OpenTelemetry.Instrumentation.AspNetCore`, `OpenTelemetry.Instrumentation.Http`, and the database's own, which is `Npgsql.OpenTelemetry` or `OpenTelemetry.Instrumentation.SqlClient`. A manual span comes from the subsystem's `ActivitySource`, which `AddSource` registers. `frie-enterprise:standards` decides what must be instrumented and what gets a metric.

## HTTP

- Never `new HttpClient(...)`. Use `IHttpClientFactory` or a typed `AddHttpClient<T>` registration.
- POST endpoints take a JSON body, not query-string flags.

## Canonical shapes

Match these shapes rather than re-deriving them from the rules above.

Logging, one `*Log.cs` per feature. This is the one place the `this` parameter style is correct, because the source generator's documentation has no `extension(T)` form:

```csharp
internal static partial class OrderLog
{
    [LoggerMessage(Level = LogLevel.Information, Message = "Order {OrderId} shipped with {Count} lines")]
    public static partial void OrderShipped(this ILogger logger, long orderId, int count);

    [LoggerMessage(Level = LogLevel.Trace, Message = "Order polling loop canceled during shutdown")]
    public static partial void LoopCanceled(this ILogger logger);
}
```

A catch that expects the exception still logs:

```csharp
catch (OperationCanceledException)
{
    logger.LoopCanceled();
}
```
