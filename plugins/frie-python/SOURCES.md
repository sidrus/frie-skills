# Sources

No skill loads this file. It records where each practice in `frie-python` comes from, so a rule can be checked against its source when it is questioned. A rule listed under Preferences is Brandon's own choice and needs no source.

## Checked against the page

Each of these was read on 2026-12-23 and supports the rule beside it.

| Rule | Source |
|---|---|
| `uv run` for every tool, and `ruff format --check` in the gate | Astral, uv: https://docs.astral.sh/uv/. Ruff formatter: https://docs.astral.sh/ruff/formatter/ |
| `# ty: ignore` with a rule code | Astral, ty suppression: https://docs.astral.sh/ty/suppression/ |
| `# noqa` with a rule code | Ruff, PGH004: https://docs.astral.sh/ruff/rules/blanket-noqa/ |
| Google style docstrings | Google Python Style Guide: https://google.github.io/styleguide/pyguide.html |
| `assert_never` for a closed set of cases | Python documentation, typing: https://docs.python.org/3/library/typing.html#typing.assert_never |
| A frozen dataclass | Python documentation, dataclasses: https://docs.python.org/3/library/dataclasses.html |
| `pytest-randomly` reseeds the `faker` fixture and prints the seed | pytest-randomly README: https://github.com/pytest-dev/pytest-randomly |
| The `faker` fixture | Faker, pytest fixtures: https://faker.readthedocs.io/en/master/pytest-fixtures.html |
| Zero-code instrumentation, with its packages added through uv | OpenTelemetry, Python zero-code: https://opentelemetry.io/docs/zero-code/python/. Troubleshooting: https://opentelemetry.io/docs/zero-code/python/troubleshooting/ |

## Partly supported

| Rule | Source and gap |
|---|---|
| A contract is what `__init__.py` lists in `__all__` | Python tutorial, Packages: https://docs.python.org/3/tutorial/modules.html#importing-from-a-package. The page says `__all__` governs `import *`, so nothing enforces the boundary. |

## Preferences

- uv, ruff, and ty as the toolchain.
- Time as an injected `Callable[[], datetime]`.
- No fixture that returns a function.
