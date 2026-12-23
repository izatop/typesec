## Quick start

Use `pipeline(step)` when the first stage accepts typed input. Use `pipeline<T>()` to start with an identity pipeline for an existing type. A pipeline started with `schema(...)` also exposes `parse(unknown)`.

```ts
import {pipeline, schema} from "@typesec/pipe";
import z from "zod";

const valueFromRequest: unknown = "hello";
const parseLength = pipeline(schema(z.string())).pipe((value) => value.length);

parseLength.run("hello"); // 5
parseLength.parse(valueFromRequest); // accepts unknown, validates with z.string()

const normalizeName = pipeline<string>()
    .pipe((value) => value.trim())
    .pipe((value) => value.toLowerCase());
```

`run(value)` accepts the pipeline's `TInput`. On a schema-rooted pipeline, `parse(value)` accepts `unknown`, validates it with the root schema, and runs the remaining steps. Pipelines without a root schema do not expose `parse`.

To validate the final result, pass an output schema as the second argument:

```ts
const measure = pipeline(schema(z.string()), schema(z.number().positive())).pipe((value) => value.length);

measure.parse("hello"); // 5
measure.parse(""); // throws ZodError: the result 0 is not positive
```
