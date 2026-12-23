# Data Access: EF Core

Applies when the repo reads and writes through EF Core. A repo on Dapper or other hand-written SQL uses `data-access-dapper.md` instead. The rules that hold for both, such as type ownership, the signature table, and API mapping, are in `dotnet-layering.md`.

## The DbContext is the repository

EF already provides the repository and the unit of work. `DbSet<T>` is the repository, `SaveChangesAsync` is the transaction, and the model configuration is the mapping. Services query the context directly with LINQ. A repository class over a `DbContext` can only forward, so it does not exist, and neither does an interface over the context, because tests run against the real database.

- The context is `internal` to the project that owns its tables. Nothing outside that project can reach them, which makes the context the persistence boundary.
- Under Blazor Server, or from any singleton, inject `IDbContextFactory<T>` and create one context per operation with `await using`. A long-lived context accumulates tracked state across unrelated work.
- Raw SQL stays out of services. When LINQ cannot express a query, the `FromSql` call lives in a query extension, below.

## Entities are classes

`DbSet<T>` holds a `sealed class` with the `*Entity` suffix, never a record. EF tracks an entity by reference and doesn't support updating an immutable one.

- Every mapped property has a `get` and a `set`, including the key, because EF writes the generated value to it. A non-nullable property that the caller must supply is `required`.
- An entity never overrides `Equals`.
- A collection navigation is never null and starts as `[]`.
- A reference navigation is nullable, because it is null until a query loads it. The foreign key property's own nullability makes the relationship required or optional, so a required one never needs `null!`.
- A value with no identity of its own, such as an address, is a complex type rather than an owned entity. That type is an immutable record.

`OnModelCreating` maps column shapes with value conversions, complex types, and JSON columns, and gives a converted collection a `ValueComparer`. Expression-tree lambdas in that configuration follow the `== null` and `Array.Empty<T>()` exceptions in the `frie-dotnet` C# reference.

## Queries

- A read ends by projecting to a domain record. `ToDomain()` extends `IQueryable<T>` of the entity, so the mapping runs as SQL, and EF tracks nothing because the result doesn't contain an entity.
- A read that needs part of a record projects to a smaller record.
- Every list read is bounded, per the rejected shapes in `frie-enterprise:standards`.
- A filter or ordering used by more than one query is a static extension over `IQueryable<T>` in a `*QueryExtensions.cs` beside the context, using an `extension(IQueryable<T>)` block. That keeps query logic DRY and pure, with nothing to inject.

## Writes

- Inserts are `Add` of the mapped entity, then `SaveChangesAsync`.
- Set-based updates and deletes are `ExecuteUpdateAsync` and `ExecuteDeleteAsync`, which run in the database without loading rows.
- A tracked load, modify, and save is the deliberate exception, used when the change depends on the loaded state. It is the only query that returns an entity.

## Constraint violations

Integrity lives in the database, so a write can come back as a constraint violation. The service classifies it at the call site, catching `DbUpdateException` and dispatching on the provider exception's structured fields, which are `SqlState` and `ConstraintName` for Npgsql. The constraint name is a `const` on the context, passed to `HasDatabaseName` or `HasName` in the model and matched in the catch filter, so the two cannot drift.

## Schema and migrations

- A context in a modular solution owns a schema. It sets `HasDefaultSchema` and puts `MigrationsHistoryTable` in that same schema, so each module's migrations are independent.
- Migrations are generated with `dotnet ef migrations add` against the context and committed alongside the model change that produced them.

## Testing

The EF in-memory provider and SQLite never stand in for the real provider, because they skip the constraints and SQL translation that determine the behavior.

## Canonical shapes

The `internal` context, with its schema and a named constraint:

```csharp
internal sealed class SalesDbContext(DbContextOptions<SalesDbContext> options) : DbContext(options)
{
    public const string Schema = "sales";
    public const string OrderNumberIndex = "ix_orders_store_id_number";

    public DbSet<OrderEntity> Orders => Set<OrderEntity>();

    public DbSet<OrderLineEntity> OrderLines => Set<OrderLineEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);

        modelBuilder.Entity<OrderEntity>(order =>
        {
            order.HasKey(entity => entity.Id);
            order
                .HasIndex(entity => new { entity.StoreId, entity.Number })
                .IsUnique()
                .HasDatabaseName(OrderNumberIndex);
        });
    }
}
```

An entity with a collection navigation, and the child whose non-nullable `OrderId` makes the relationship required:

```csharp
internal sealed class OrderEntity
{
    public long Id { get; set; }

    public required Guid StoreId { get; set; }

    public required string Number { get; set; }

    public OrderStatus Status { get; set; }

    public List<OrderLineEntity> Lines { get; set; } = [];
}

internal sealed class OrderLineEntity
{
    public long Id { get; set; }

    public long OrderId { get; set; }

    public OrderEntity? Order { get; set; }

    public required string Sku { get; set; }

    public required int Quantity { get; set; }
}
```

Both directions of the mapping, with the read direction over the query:

```csharp
internal static class OrderEntityMappingExtensions
{
    extension(IQueryable<OrderEntity> orders)
    {
        public IQueryable<Order> ToDomain() => orders.Select(order => new Order(
            order.Id,
            order.StoreId,
            order.Number,
            order.Lines.Select(line => new OrderLine(line.Sku, line.Quantity)).ToList())
        {
            Status = order.Status,
        });
    }

    extension(Order order)
    {
        public OrderEntity ToEntity() => new()
        {
            Id = order.Id,
            StoreId = order.StoreId,
            Number = order.Number,
            Status = order.Status,
            Lines = [.. order.Lines.Select(line => new OrderLineEntity { Sku = line.Sku, Quantity = line.Quantity })],
        };
    }
}
```

A shared filter as a query extension:

```csharp
internal static class OrderQueryExtensions
{
    extension(IQueryable<OrderEntity> orders)
    {
        public IQueryable<OrderEntity> FilterToOpen() =>
            orders.Where(order => order.Status == OrderStatus.Placed || order.Status == OrderStatus.Packing);
    }
}
```

A service with a bounded read that projects, and a write that classifies the constraint at the call site:

```csharp
internal sealed class OrderService(IDbContextFactory<SalesDbContext> contexts)
{
    private const int MaxOrders = 500;

    public async Task<IReadOnlyList<Order>> ListOpenAsync(Guid storeId, CancellationToken cancellationToken)
    {
        await using var context = await contexts.CreateDbContextAsync(cancellationToken);

        return await context.Orders
            .Where(order => order.StoreId == storeId)
            .FilterToOpen()
            .OrderBy(order => order.Number)
            .Take(MaxOrders)
            .ToDomain()
            .ToListAsync(cancellationToken);
    }

    public async Task<Result<Order>> PlaceAsync(Order order, CancellationToken cancellationToken)
    {
        await using var context = await contexts.CreateDbContextAsync(cancellationToken);

        var entity = order.ToEntity();
        context.Orders.Add(entity);

        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: SalesDbContext.OrderNumberIndex,
        })
        {
            return new Result<Order>.Failure(new OrderNumberTaken(order.Number));
        }

        return new Result<Order>.Success(order with { Id = entity.Id });
    }
}
```
