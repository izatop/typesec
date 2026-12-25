# TypeSec rules

These rules apply to TypeSec and every project built with it. Follow them first, then the relevant
TypeSec skills, then project conventions. Report conflicts and apply the higher-priority standard.
Keep project-specific business rules and language choices. Apply the standard to the code you touch.
Do not expand a task into a repository-wide migration.

Throughout, `<typesec>` is the path to the TypeSec checkout — the submodule directory in a
consuming project, which is always under `vendor/` and normally `vendor/typesec`, or `.` inside the
checkout itself.

## Bun

Use Bun by default for scripts, dependencies, tests, type checks and builds. Use `bun install`,
`bun run <script>` and `bunx`. Run `bun test` for unit tests, `bun run test:integration` for integration
tests and `bun run check` for workspace types. Prefer TypeSec APIs and Bun built-ins before adding tools.

## Development workflow

- Read the relevant code, tests and instructions first. Check the working tree for concurrent changes.
- State assumptions, identify tradeoffs and resolve material ambiguity before implementing.
- Define the observable result and how to check it. Reproduce a bug before fixing it.
- Choose the simplest solution that meets the requirement. Avoid speculative abstractions and unrelated cleanup.
- Preserve unrelated edits. Remove unused code introduced by your change. Review the diff before reporting results.
- Use the project's language for prose. For work on TypeSec itself, also read the
  [maintainer instructions](maintainers.md).
- Before adding a helper, type or dependency, search the project and the pinned TypeSec API.
  In a consuming project use `bun run typesec:api search <keywords>` and `bun run typesec:api show <symbol>`.
  Verify the public import and explain any missing capability before adding a dependency.

## Choose by task

Read the linked rules only for the areas you touch. Use the skill for the operation you are performing.
Combine rows when a change crosses boundaries. Resolve links relative to the containing file.
Do not follow unrelated links or preload the entire directory.

| Task                                                                  | Rules                                 | Skill                                                  |
| --------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------ |
| Run commands, choose Bun APIs or build a frontend                     | [Bun](rules/bun.md)                   | [Development](skills/typesec-development/SKILL.md)     |
| Choose a library, inspect APIs, update submodules or manage the cache | [Dependencies](rules/dependencies.md) | [Development](skills/typesec-development/SKILL.md)     |
| Write or review code, imports or formatter settings                   | [Code style](rules/code-style.md)     | [Code style](skills/typesec-code-style/SKILL.md)       |
| Design boundaries or shared types                                     | [Architecture](rules/architecture.md) | [Architecture](skills/typesec-architecture/SKILL.md)   |
| Validate input or compose typed steps                                 | [Architecture](rules/architecture.md) | [Pipelines](skills/typesec-pipe/SKILL.md)              |
| Design MRPC domains, group contracts or implement procedures          | [Architecture](rules/architecture.md) | [MRPC](skills/typesec-mrpc/SKILL.md)                   |
| Start tasks, cancel work or release resources                         | [Runtime](rules/runtime.md)           | [Runtime](skills/typesec-runtime/SKILL.md)             |
| Write a unit, add web routes or run a package with `unit run`         | [Runtime](rules/runtime.md)           | [Units](skills/typesec-unit/SKILL.md)                  |
| Configure modes, HMR or source maps                                   | [Environment](rules/environment.md)   | —                                                      |
| Write, classify or run unit and integration tests                     | [Testing](rules/testing.md)           | [Testing](skills/typesec-testing/SKILL.md)             |
| Change exports, signatures or symbol documentation                    | [Public API](rules/public-api.md)     | [JSDoc](skills/typesec-jsdoc/SKILL.md)                 |
| Write guides or generate README files                                 | [Public API](rules/public-api.md)     | [Documentation](skills/typesec-documentation/SKILL.md) |
| Change the Docker build context                                       | [Docker](rules/docker.md)             | —                                                      |
| Resume work, maintain local notes or run checks                       | [Workflow](rules/workflow.md)         | —                                                      |

## Completion

Verify the changed behavior and run the [project checks](rules/workflow.md#verify-before-reporting-done).
Review the final diff, record results and report skipped checks. Passing checks alone do not authorize a commit.
