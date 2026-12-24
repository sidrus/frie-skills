# Sources

No skill loads this file. It records where each practice in `frie-java` comes from, so a rule can be checked against its source when it is questioned. A rule listed under Preferences is Brandon's own choice and needs no source.

## Checked against the page

Each of these was read on 2026-12-23, or on 2026-12-24 where the row says so, and supports the rule beside it.

| Rule | Source |
|---|---|
| `@NullMarked` on every package, because packages are not hierarchical | JSpecify user guide: https://jspecify.dev/docs/user-guide/ |
| NullAway under Error Prone | NullAway README: https://github.com/apache/nullaway |
| No `castToNonNull` | NullAway, Suppressing Warnings: https://github.com/apache/nullaway/wiki/Suppressing-Warnings. NullAway doesn't ship an implementation, so a repo would write its own. |
| `@Override` on every override | Error Prone, MissingOverride: https://errorprone.info/bugpattern/MissingOverride |
| Spotless with palantir-java-format | Spotless Gradle plugin: https://github.com/diffplug/spotless/tree/main/plugin-gradle |
| `Optional` as a return type | Java 21 API, Optional: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html |
| `List.copyOf` and `List.of` are unmodifiable | Java 21 API, List: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html |
| An injected `Clock` | Java 21 API, Clock: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/Clock.html |
| A sealed interface with an exhaustive `switch` and no `default` | Java 21, Pattern matching for switch: https://docs.oracle.com/en/java/javase/21/language/pattern-matching-switch.html |
| Gradle toolchains, version catalog, test fixtures, and JVM Test Suite | Gradle: https://docs.gradle.org/current/userguide/toolchains.html, https://docs.gradle.org/current/userguide/version_catalogs.html, https://docs.gradle.org/current/userguide/java_testing.html, and https://docs.gradle.org/current/userguide/jvm_test_suite_plugin.html. The JVM Test Suite plugin is still incubating. |
| `@RegisterExtension` in an instance field, and a new instance for each test | JUnit 6.1.3: https://docs.junit.org/6.1.3/extensions/registering-extensions.html and https://docs.junit.org/6.1.3/writing-tests/test-instance-lifecycle.html. JUnit 6 needs Java 17. |
| `TestExecutionExceptionHandler` sees a failing test's exception | JUnit 6.1.3: https://docs.junit.org/6.1.3/extensions/exception-handling.html |
| AssertJ exception assertions and recursive comparison | AssertJ: https://docs.assertj.dev/assertj-core/3.27/assertions-guide/exception-assertions/ and https://docs.assertj.dev/assertj-core/3.27/assertions-guide/recursive-comparison/ |
| Datafaker with a seeded `Random` | Datafaker: https://www.datafaker.net/documentation/usage/ |
| `@WithSpan`, and trace identifiers in the log context | OpenTelemetry, Java agent annotations: https://opentelemetry.io/docs/zero-code/java/agent/annotations/ |
| A caught `InterruptedException` restores the flag | Java 26 API, Thread: https://docs.oracle.com/en/java/javase/26/docs/api/java.base/java/lang/Thread.html. The Java 21 page does not include this guidance. Read on 2026-12-24. |
| Java 21 is a supported long-term support release | Oracle Java SE Support Roadmap: https://www.oracle.com/java/technologies/java-se-support-roadmap.html. The latest one is 25, and 21 as the floor is Brandon's choice. Read on 2026-12-24. |

## Preferences

- Package-private by default, with the contract in an `api` package.
- Unchecked exceptions only.
- No `@DisplayName` and no `@Nested`.
- Mockito, where a fake cannot be written.
- Logback as the SLF4J backend.
