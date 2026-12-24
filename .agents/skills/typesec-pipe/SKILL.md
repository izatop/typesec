---
name: typesec-pipe
description: Use when composing TypeSec validation, transformations, typed pipelines, declared outputs or state transitions with @typesec/pipe.
---

# Compose a typed flow

Read the [boundary rules](../../rules/architecture.md) and check the pinned
[pipe guide](../../../packages/pipe/doc/quick-start.md).

1. Identify the trusted input type and the expected result. A single boundary check can use Zod directly.
   Start with `pipeline(schema(...))` for unknown input that needs further processing.
2. Use `parse` for unknown data. Use `run` for typed input. A pipeline started with `pipeline<T>()`
   cannot parse arbitrary input.
3. Separate transformations from constraints. Check `refine` for narrowing, `match` for branching
   and `transitions` for allowed state changes. Check signatures with `api show` before composing steps.
4. Declare an output schema when the final result requires runtime validation.

```ts
import {pipeline, schema} from "@typesec/pipe";
import z from "zod";

const measure = pipeline(schema(z.string()), schema(z.number().positive())).pipe((text) => text.length);

measure.parse("hello"); // 5
```

Verify invalid input (a number), a failing output (an empty string) and a valid value separately.
Check inferred types with the [testing skill](../typesec-testing/SKILL.md). For a state graph,
exercise permitted and rejected transitions.
