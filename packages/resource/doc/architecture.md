## Architecture and concepts

A registry belongs to one task controller. It holds a container for each registered factory.
A container creates resources on request and tracks the disposable ones until it closes.

### Reuse policy

| Policy       | Function                      | Class            | Result                                                |
| ------------ | ----------------------------- | ---------------- | ----------------------------------------------------- |
| `persistent` | `resource(create)`            | static `persist` | All requests share the first successful result.       |
| `factory`    | `resource(create, "factory")` | static `factory` | Each request calls the factory and gets a new result. |

Use an arrow function for a function factory. The registry treats a function that you can call with `new` as a class.
A class needs one of the static methods:

```ts
import {resolve, resource} from "@typesec/resource";

class Session {
    public static persist(): Session {
        return new this();
    }
}

resource(Session);

const session = await resolve(Session);
```

The factory or the class is the registration key. A second registration of the same key throws.
You can pass the key or the container to `resolve`.

### Lifetime

`resource` and `resolve` always use the registry of the shared runtime, even inside a child task.
For resources that must close with a task, use the registry of that task:

```ts
import {ResourceRegistry} from "@typesec/resource";
import {runtime} from "@typesec/runtime";

await using task = runtime().spawn("Import");
const files = ResourceRegistry.use(task).createFactory(() => new AsyncDisposableStack());

await files.resolve();
```

With the `factory` policy, the container keeps each disposable result until it closes.
Use a task registry for short-lived results, so that they do not collect in the runtime.

### Release

- When the controller closes, the registry closes its containers one at a time, in reverse order of registration.
  Register a dependency before the resources that use it.
- A container releases its resources concurrently and waits for all of them. If a cleanup fails, disposal rejects.
- After disposal, `resolve` rejects. If a factory finishes after disposal, the container releases the result
  and the request rejects.
