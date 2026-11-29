# Java Tests

## Runner and assertions

- Tests run on JUnit Jupiter with AssertJ. Assert with `assertThat(actual).isEqualTo(expected)` and its relatives, never JUnit's `assertTrue` or `assertEquals`.
- Run the red with `./gradlew test --tests '<Class>.<method>'`.
- An expected exception is asserted with `assertThatExceptionOfType(X.class).isThrownBy(...)` and then on its typed fields, never with `withMessage` or `hasMessage`.
- A class without value equality is compared with `usingRecursiveComparison()` rather than field by field.
- Endpoint authorization is one `@ParameterizedTest`.
- The mocking library is Mockito.

## Names and structure

- Names are `method_expectedBehavior_condition`, such as `ship_rejectsOrder_whenAlreadyShipped` or `ship_createsShipment_byDefault`. Each part is lowerCamelCase, underscores separate the parts, and the condition starts with `when` or is `byDefault`.
- The method name is the test's whole name, so a test has no `@DisplayName` and tests are not grouped with `@Nested`.
- A test class is named for its unit with a `Test` suffix, such as `OrderServiceTest`. Test classes, test methods, and lifecycle methods are package-private.
- Per-test state lives in field initializers, because JUnit creates a new instance for each test method. `@BeforeEach` holds only setup that an initializer can't express.

## Data and support

- Test data comes from Datafaker (`net.datafaker:datafaker`). Each domain type gets one faker class that takes the test's `Faker` in its constructor, with a `withX` override for each property a test may pin.
- The seed mechanism is `SeededFaker`, a JUnit extension in the test fixtures. A test class registers one in an instance field with `@RegisterExtension`, so each test gets its own generator. It reads the seed from the `faker.seed` system property or draws a new one, and attaches the seed to the exception of a failing test.
- No class holds a `static` `Faker`, and nothing but `SeededFaker` constructs one.
- Replay a failure with `./gradlew test --tests '<Class>.<method>' -Dfaker.seed=<seed>`. Gradle does not pass its own system properties to the test JVM, so the build sets `systemProperty("faker.seed", ...)` on every `Test` task when the property is present.
- The shared test-support module is the `java-test-fixtures` Gradle plugin's `src/testFixtures/java` source set. Other projects consume it with `testImplementation(testFixtures(project(":<name>")))`.
- Integration tests live in their own source set, declared through Gradle's JVM Test Suite plugin.

## Canonical shapes

The seeded generator, in `src/testFixtures/java`:

```java
public final class SeededFaker extends Faker implements TestExecutionExceptionHandler {
    private static final String SEED_PROPERTY = "faker.seed";

    private final long seed;

    public SeededFaker() {
        this(Long.getLong(SEED_PROPERTY, new Random().nextLong()));
    }

    private SeededFaker(long seed) {
        super(Locale.US, new Random(seed));
        this.seed = seed;
    }

    @Override
    public void handleTestExecutionException(ExtensionContext context, Throwable throwable) throws Throwable {
        throwable.addSuppressed(new IllegalStateException("Replay with -D" + SEED_PROPERTY + "=" + seed));
        throw throwable;
    }
}
```

One faker per domain type, beside it:

```java
public final class OrderFaker {
    private final OrderId id;
    private OrderStatus status;
    private @Nullable Address shippingAddress;

    public OrderFaker(Faker faker) {
        id = new OrderId(faker.number().randomNumber());
        status = faker.options().option(OrderStatus.class);
        shippingAddress = new Address(faker.address().streetAddress(), faker.address().city());
    }

    public OrderFaker withStatus(OrderStatus status) {
        this.status = status;
        return this;
    }

    public OrderFaker withShippingAddress(@Nullable Address shippingAddress) {
        this.shippingAddress = shippingAddress;
        return this;
    }

    public Order generate() {
        return new Order(id, status, List.of(), shippingAddress);
    }
}
```

A state-based test asserting on the value:

```java
class OrderServiceTest {
    @RegisterExtension
    final SeededFaker faker = new SeededFaker();

    private final FakeShipmentGateway shipments = new FakeShipmentGateway();
    private final OrderService service = new OrderService(shipments);

    @Test
    void ship_rejectsOrder_whenAlreadyShipped() {
        Order order = new OrderFaker(faker).withStatus(OrderStatus.SHIPPED).generate();

        ShipResult result = service.ship(order);

        assertThat(result).isEqualTo(new ShipResult.AlreadyShipped(order.id()));
    }
}
```
