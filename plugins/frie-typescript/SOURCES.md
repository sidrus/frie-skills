# Sources

No skill loads this file. It records where each practice in `frie-typescript` comes from, so a rule can be checked against its source when it is questioned. A rule listed under Preferences is Brandon's own choice and needs no source.

## Checked against the page

Each of these was read on 2026-12-23 and supports the rule beside it.

| Rule | Source |
|---|---|
| The compiler options | TypeScript, TSConfig reference: https://www.typescriptlang.org/tsconfig/. `strict` is on by default since 6.0, and the other options are off. |
| A `default` arm that assigns to `never` | TypeScript handbook, Narrowing: https://www.typescriptlang.org/docs/handbook/2/narrowing.html |
| `using` and `await using` | TypeScript 5.2 release notes: https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-2.html |
| `noDoubleEquals` and `noNonNullAssertion` are recommended rules, and `noConsole` is not | Biome rules: https://biomejs.dev/linter/rules/no-double-equals/, https://biomejs.dev/linter/rules/no-non-null-assertion/, and https://biomejs.dev/linter/rules/no-console/ |
| A `biome-ignore` states its reason | Biome, Suppressions: https://biomejs.dev/guides/suppressions/ |
| A `faker` fixture on an extended `test`, and `onTestFailed` | Vitest, Test context: https://vitest.dev/guide/test-context. The sample was run on Vitest 5.1.2 with Faker 10.6.0 and Zod 4.6.7. |
| A `Faker` instance with its own seed | Faker: https://fakerjs.dev/api/faker.html |
| ES modules need the OpenTelemetry loader hook | OpenTelemetry JavaScript, ESM support: https://github.com/open-telemetry/opentelemetry-js/blob/main/doc/esm-support.md |
| Pino lines hold `trace_id` and `span_id` | instrumentation-pino README: https://github.com/open-telemetry/opentelemetry-js-contrib/tree/main/packages/instrumentation-pino |
| State that can be computed is not state, and an effect only synchronizes | React, You Might Not Need an Effect: https://react.dev/learn/you-might-not-need-an-effect |
| A stable `key` | React, Rendering Lists: https://react.dev/learn/rendering-lists |
| Elements found by role first | Testing Library, Queries: https://testing-library.com/docs/queries/about/ |

## Partly supported

| Rule | Source and gap |
|---|---|
| Never fetch in an effect | React, useEffect: https://react.dev/reference/react/useEffect. The page allows it and recommends a framework or a client-side cache. |

## Preferences

- npm, Biome, Vitest, Zod, pino, and TanStack Query.
- `undefined` as the only absent value.
- Never `enum`, and never a default export.
- Props passed down at most two levels.
- No nested `describe`.
