# Sources

No skill loads this file. It records where each practice in `frie-dotnet` comes from, so a rule can be checked against its source when it is questioned. A rule listed under Preferences is Brandon's own choice and needs no source.

## Checked against the page

Each of these was read on 2026-12-23, or on 2026-12-24 where the row says so, and supports the rule beside it.

| Rule | Source |
|---|---|
| Tests run on Microsoft.Testing.Platform, selected in `global.json`, and `--filter-method` runs one test | Microsoft, `dotnet test`: https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-test. xUnit.net, Microsoft Testing Platform: https://xunit.net/docs/getting-started/v3/microsoft-testing-platform |
| xUnit creates a new class instance for each test | xUnit.net, Shared Context: https://xunit.net/docs/shared-context |
| Bogus generators take their own seed through `UseSeed` or `Random` | Bogus README: https://github.com/bchavez/Bogus |
| AwesomeAssertions in place of FluentAssertions | AwesomeAssertions, an Apache-2.0 fork: https://awesomeassertions.org/. FluentAssertions 8 has a commercial license. |
| `is null` and `[]` are compile errors in an expression tree | Microsoft, Expression tree restrictions: https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/compiler-messages/expression-tree-restrictions |
| RCS1248 checks for `is null`, and needs both settings | Roslynator, RCS1248: https://josefpihrt.github.io/docs/roslynator/analyzers/RCS1248/ |
| A repeated constant array is hoisted | Microsoft, CA1861: https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1861 |
| A hoisted compile-time constant is a `const` | Microsoft, CA1802: https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1802. The rule is off by default. |
| The indexer and `Count` in place of `Enumerable` methods on a list | Microsoft, CA1826: https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1826 |
| `IDE*` rules run in a build only with `EnforceCodeStyleInBuild` | Microsoft, Code analysis overview: https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/overview |
| Braces are IDE0011 | Microsoft, IDE0011: https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0011 |
| `TimeProvider`, faked with `FakeTimeProvider` | Microsoft, TimeProvider overview: https://learn.microsoft.com/en-us/dotnet/standard/datetime/timeprovider-overview |
| A `union` or a `closed` hierarchy gives a switch with no discard arm from C# 15 | Microsoft, What's new in C# 15: https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/csharp-15 |
| `--filter-method` takes the fully qualified name | xUnit.net source, the option's help text: https://github.com/xunit/xunit/blob/66860da79f4ce2c1392e8cd6216e75e5de7d307f/src/common/MicrosoftTestingPlatform/CommandLineOptionsProvider.cs. Read on 2026-12-24. |
| `Soenneker.Utils.AutoBogus` in place of `AutoBogus` | Soenneker.Utils.AutoBogus README: https://github.com/soenneker/soenneker.utils.autobogus. AutoBogus on NuGet, last published in 2021: https://www.nuget.org/packages/AutoBogus/. Read on 2026-12-24. |

## Partly supported

| Rule | Source and gap |
|---|---|
| A `static readonly` array and field naming | CA1861 supports the field. The `_camelCase` name for a private static field is Brandon's choice. |
| A Windows-1252 fixture needs `CodePagesEncodingProvider` | Microsoft, CodePagesEncodingProvider: https://learn.microsoft.com/en-us/dotnet/api/system.text.codepagesencodingprovider. The page documents the provider and doesn't state the failure without it. |
| The runner reports a test's output with its failure | xUnit.net, Capturing Output: https://xunit.net/docs/capturing-output. The page covers `ITestOutputHelper` and doesn't limit the output to failing tests. |

## Preferences

- `string.Empty` in place of `""`.
- No awaited call dereferenced in place.
- Every line-breaking rule in `formatting.md`.
- A named record in place of a tuple, and no `using` alias.
- XML docs only on a contract.
