## Architecture and concepts

Each example is a separate TypeScript module. You can run each example independently.

The table shows the import paths relative to `@typesec/the`.
For example, use `import {ttl} from "@typesec/the/ttl"` for `/ttl`.

- For modules in the second column, you can also import named exports from `@typesec/the`.
- For modules in the third column, use the full path to the module.

| Task                                                                     | Module or package root          | Module only          |
| ------------------------------------------------------------------------ | ------------------------------- | -------------------- |
| [Group and transform data](advanced-usage.md#arrays-and-objects)         | `/array`, `/object`             |                      |
| [Compose functions](advanced-usage.md#functions)                         | `/fn`                           |                      |
| [Validate input](advanced-usage.md#guards-and-assertions)                | `/assert`, `/errors`            | `/guard`, `/blank`   |
| [Convert values](advanced-usage.md#numbers-strings-and-bytes)            | `/numbers`, `/string`           | `/bytes`             |
| [Calculate expiration times](advanced-usage.md#dates-and-durations)      |                                 | `/date`, `/ttl`      |
| [Check configuration](advanced-usage.md#environment)                     | `/env`                          |                      |
| [Run and coordinate work](advanced-usage.md#tasks-and-promises)          | `/task`                         | `/async`             |
| [Cache or assign a value](advanced-usage.md#references-and-constructors) |                                 | `/async`, `/classes` |
| [Subscribe to events](advanced-usage.md#events)                          | `/dispatcher`                   |                      |
| [Release resources](advanced-usage.md#resource-cleanup)                  |                                 | `/disposable`        |
| [Check types and test guards](advanced-usage.md#types-and-testing)       | `/type`, `/test`, `/primitives` |                      |
