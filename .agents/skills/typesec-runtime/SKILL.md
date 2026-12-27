---
name: typesec-runtime
description: Use when implementing TypeSec application startup, task ownership, shutdown, cancellation, environment modes or resource disposal.
---

# Own tasks and resources

Read the [runtime rules](../../rules/runtime.md). For mode-dependent behavior, also check the
[environment policy](../../rules/environment.md).
Check the pinned contracts of `main`, `runtime`, `use` and `TaskController.run`.

1. Start the application through `main`. If the package exports a [unit](../typesec-unit/SKILL.md), `cli/unit` calls `main`. Read the validated mode with `getNodeEnv()`.
2. Use `runtime()` for the shared controller and `use()` for the active task. Assign cleanup immediately
   after acquiring a resource. Use a local disposable scope for shorter lifetimes.
3. Use `run` for a child task. Its result must be disposable, null or undefined. The controller releases
   a returned resource before the caller resumes. Avoid registering the same cleanup twice.
4. For work that must stop on process shutdown, pass `use().signal`. A parent passes its abort to its live children.
   An abort resolves `watch()` but does not dispose of the task: return from it. After an abort, `spawn` and `run` fail.

```ts
import {main, runtime, use} from "@typesec/runtime";

void main(async () => {
    const timer = setInterval(() => {}, 1000);
    use().defer(() => clearInterval(timer));

    await runtime().run(() => {
        use().signal.throwIfAborted();

        return undefined;
    });

    return undefined;
});
```

The entry task clears the timer when it ends, including on failure. Verify cleanup order and exactly-once
release on success and failure. Test cancellation separately from disposal. Run process-level checks in an
isolated process with an explicit mode. The test host does not exit the process.
