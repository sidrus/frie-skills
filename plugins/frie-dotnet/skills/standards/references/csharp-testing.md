# C# Tests

- Names are `Method_ExpectedBehavior_Condition`, such as `Ship_RejectsOrder_WhenAlreadyShipped`.
- Tests run on xUnit.net, through the latest `xunit.v3` package, on Microsoft.Testing.Platform. The test project sets `<UseMicrosoftTestingPlatformRunner>true</UseMicrosoftTestingPlatformRunner>`, and the repo's `global.json` sets `"test": { "runner": "Microsoft.Testing.Platform" }`.
- A set of cases is one `[Theory]`.
- Assertions use AwesomeAssertions, never FluentAssertions.
- Run the red with `dotnet test --filter-method` and the test's fully qualified name.
- Test data comes from Bogus, with `Soenneker.Utils.AutoBogus` where auto-generation is needed and never the abandoned `AutoBogus`. Each domain type gets one `Faker<T>`.
- The seed mechanism is a `TestSeed` class in TestSupport. A test class takes `ITestOutputHelper` in its constructor and creates one `TestSeed` from it, and xUnit creates a new class instance for each test, so each test gets its own seed. `TestSeed` reads the seed from the `BOGUS_SEED` environment variable or draws a new one, and writes it to the test output, which the runner reports with a failing test.
- Every `Faker<T>` and `Faker` a test uses is created with that seed, through `UseSeed` or the `Random` property, and with an explicit locale. Nothing sets the global `Randomizer.Seed`, and no test class holds a `static` faker.
- Replay a failure by setting `BOGUS_SEED` to the reported seed and running that test alone with the filter above.
- The shared test-support module is one TestSupport project referenced by every test project.
- Integration tests live in a separate `*.IntegrationTests` project.
- A Windows-1252 fixture is read with `Encoding.GetEncoding(1252)`, after TestSupport registers `CodePagesEncodingProvider.Instance` through `Encoding.RegisterProvider`. `Encoding.Latin1` is not CP1252.
