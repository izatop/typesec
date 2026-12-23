## Advanced usage

### Arrays and objects

#### Arrays

Use `array.group` to keep all items for each key. Use `array.map` to keep the last item for each key.
The [quick start](quick-start.md) shows both operations on the same input.

#### Objects

The default export of `@typesec/the/object` is `object`.
You can also import each function by name, except `object.is` and `object.isPlain`.

The functions `has`, `hasKeyOf` and `hasKeyListOf` also check inherited properties.
The copy functions `pick`, `omit` and `drop` use only enumerable own properties with string keys.

```ts
import {object, pick} from "@typesec/the/object";

const user = {id: 7, name: "Ada", token: "private"};
const profile = pick(user, "id", "name");
const renamed = object.override(profile, {name: "Lin"});

console.log(profile.name, renamed.name); // Ada Lin
console.log(object.has(profile, "token")); // false
```

### Functions

You can import functions by name. For example, use these functions.

- For type checks, use `is`, `isConstructor`, `isInstance`, `isWeakKey`, `isIterable`, `isAsyncIterable`, `isAsyncIterableIterator`, `isNullable`, `isNullish`, `truify`.
- For function calls, use `when`, `fnify`, `defnify`, `invoke`.

```ts
import {fn, when} from "@typesec/the/fn";

const label = fn.combine(
    (name: string) => name.trim(),
    (name) => when(name, name, "Guest"),
);
console.log(label(" Ada ")); // Ada
console.log(label("  ")); // Guest
```

### Guards and assertions

Use `guard.make<T>` to convert a function that returns a boolean into a type guard.
The function must check all requirements of `T`.
You can also import `make` by name.

#### Blank values

`isBlank` returns `true` for the following inputs.

- `null` or `undefined`
- An empty string
- An empty array or an array that contains only empty slots or `undefined`
- An object other than an array that has no enumerable own properties with string keys

A string that contains only spaces is not blank.
The values `0` and `false` are not blank.

#### Exceptions

If a check succeeds, `assert` and `assert.validate` narrow the type of the input.
If a check fails, the type of exception depends on the second argument.

If you supply a message, `assert` throws `AssertionException`.
For the same message, `assert.validate` throws `ValidationException`.

You can also supply an error or a function that returns an error.
Both checks throw the error that you supply.
The checks call the function only if the check fails.

`ApplicationException` extends `Error`.
`AssertionException`, `ValidationException` and `NotFoundException` extend `ApplicationException`.
Other subclasses name common failures:

| Exception                  | Failure                                                          |
| -------------------------- | ---------------------------------------------------------------- |
| `UnauthenticatedException` | A caller that did not prove its identity.                        |
| `ForbiddenException`       | A caller without permission for the action.                      |
| `ConflictException`        | An action that conflicts with the state of a resource.           |
| `RateLimitException`       | A caller that exceeds the permitted number of actions.           |
| `NotImplementedException`  | A feature that is not implemented.                               |
| `UpstreamException`        | An error from an external service.                               |
| `UnavailableException`     | A temporary state in which the application cannot do the action. |
| `TimeoutException`         | An operation that did not finish in time.                        |

`RateLimitException` also takes the limit that the caller exceeded:

```ts
throw new RateLimitException("Too many logins", {max: 5, window: "1m", retryAfter: 20_000});
```

The exceptions do not contain an HTTP status. `WebUnit` from `@unit/web` selects it by the name of the class.

`AssertionError` is another name for `AssertionException`.
The value of `AssertionException.code` is `ERR_ASSERTION`.

```ts
import {assert} from "@typesec/the/assert";
import {isBlank} from "@typesec/the/blank";
import {ValidationException} from "@typesec/the/errors";
import {guard} from "@typesec/the/guard";

const isName = guard.make<string>((v) => typeof v === "string" && !isBlank(v.trim()));
const input: unknown = " Ada ";
assert.validate(isName(input), () => new ValidationException("Name required"));
console.log(input.trim()); // Ada
```

### Numbers, strings and bytes

The numeric comparison functions do not convert strings to numbers.
The units for `bytes.size` are `b`, `Kb`, `Mb`, `Gb`, `Tb` and `Pb`, in order of size.

```ts
import {bytes} from "@typesec/the/bytes";
import {numbers} from "@typesec/the/numbers";
import {string} from "@typesec/the/string";

const limit = bytes.size("Mb", numbers.toFinite("1.5", 1));
console.log(limit); // 1572864
console.log(string.cmp("JSON", "json")); // true
```

### Dates and durations

Use `date` to add time to a date or subtract time from a date.
Use `ttl` to specify a duration.
The name `dateUtils` is deprecated.

The unit names are case-sensitive. For example, `+1d` adds one day to a date.
The duration `1D` is 24 hours.

```ts
import {date} from "@typesec/the/date";
import {ttl} from "@typesec/the/ttl";

const start = date.fromTimestamp(0);
const end = date.shift(start, "+1d");
console.log(date.toTimestamp(end)); // 86400
console.log(ttl.toSeconds("1D")); // 86400
console.log(ttl.parse("30m")); // 1800000
```

### Environment

`detectRuntime()` returns `"bun"`, `"node"`, `"browser"` or `"unknown"`.
`createStrict` reads the variables from the object that you supply.
If you omit this object, `createStrict` reads `process.env`.

1. Specify the type of the configuration.
2. For each required variable, set the rule to `true` or to a default string.
3. Call `createStrict` with the rules.
4. Read a variable directly or with `get`.

To select a group of variables, use `pick`.

A default applies only if the key is absent.
If a required variable is blank, `createStrict` throws `AssertionException`.

```ts
import {createStrict} from "@typesec/the/env";

type Config = {HOST: string; PORT: string};
const env = createStrict<Config>({HOST: true, PORT: "8080"}, {HOST: "localhost"});
console.log(env.get("HOST"), env.PORT); // localhost 8080
console.log(env.pick(["PORT"]).PORT); // 8080
```

### Tasks and promises

#### Task results

For `task.run`, supply the arguments as a tuple or as a function that returns a tuple.

#### Time limits

Specify the time limit for `DeadlineTimeout` in milliseconds.
If the time limit expires, the returned promise rejects.
The original operation continues.

```ts
import {DeadlineTimeout} from "@typesec/the/async";
import {task} from "@typesec/the/task";

const deadline = new DeadlineTimeout(1000); // milliseconds
const result = await task.settle(deadline.race(Promise.resolve(42)));
console.log(result.status); // fulfilled
```

### References and constructors

Use `Ref` to share the result of a function between callers.
Use `ReadonlyRef` to assign a value only once.

#### Ref

If you supply a factory, the first call to `Ref.ensure` starts it.
Without a factory, set a value with `Ref.replace` before calling `Ref.ensure`.
If the factory returns a promise, all callers share the same pending promise.
The reference stores the result or the error.
After a failure, subsequent calls throw the stored error.

#### ReadonlyRef

Do not assign `undefined` to a `ReadonlyRef`.
A second assignment throws an exception.
Disposal clears the reference. It does not release the resource in the reference.

```ts
import {Ref} from "@typesec/the/async";
import {ReadonlyRef} from "@typesec/the/classes";

let calls = 0;
using cached = new Ref(async () => ++calls);
const first = cached.ensure();
console.log(first === cached.ensure()); // true

using snapshot = new ReadonlyRef<number>();
const ready = snapshot.assign(await first);
cached.update();
console.log(ready.value, await cached.ensure()); // 1 2
```

#### Constructors

Use `ctor.satisfies<P>()(target)` to check that a constructor has the static members in `P`.
TypeScript checks the members at compile time.
The function returns the original constructor with its inferred type.

### Events

For each event name, specify the argument types in a tuple.
`Dispatcher` uses this tuple to check the listener arguments at compile time.

Call the function from `listen` to unsubscribe. Call `dispose()` to remove all listeners
and prevent new subscriptions. Both calls work without `DisposableStack` or `Symbol.dispose`.
Where `Symbol.dispose` and `using` are available, you can use `using` with the dispatcher
or with a single subscription to release it at the end of the scope.

```ts
import {Dispatcher} from "@typesec/the/dispatcher";

const events = new Dispatcher<{progress: [number]}>();
const seen: number[] = [];
const unsubscribe = events.listen("progress", (value) => {
    seen.push(value);
});
events.fire("progress", 25);
unsubscribe();
events.fire("progress", 50);
events.dispose();
console.log(seen.join(", ")); // 25
```

### Resource cleanup

If a task owns a resource, use `task.run` for cleanup.
The task must return the resource.
`task.run` waits for cleanup to finish before it returns the resource.

```ts
import {toAsyncDisposable} from "@typesec/the/disposable";
import {task} from "@typesec/the/task";

const log: string[] = [];
await task.run(() => {
    log.push("open");
    return toAsyncDisposable(async () => {
        log.push("close");
    });
});
console.log(log.join(", ")); // open, close
```

### Types and testing

Use `import type` to import types from `@typesec/the/type` or `@typesec/the`.

| Task                                              | Utility types                                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Describe functions and constructors               | `Fn`, `Fnify`, `DeFnify`, `Constructor`, `ConstructorAbstract`, `Guard`, `GuardUnion`                                          |
| Model asynchronous results and resource lifetimes | `Promisify`, `MaybeThenable`, `DisposableList`, `ICancellable`                                                                 |
| Inspect records and keys                          | `Rec`, `RecKey`, `Recify`, `Prop`, `ValueOf`, `KeyOf`, `KeyOfValue`, `StringKeyOf`, `PairKeyOf`, `RequiresKeysOf`, `HasKeyOf`  |
| Transform object types                            | `Drop`, `StrictRec`, `ReMap`, `Override`, `Expand`, `PartialKeys`, `Entries`, `FromEntries`                                    |
| Work with array types                             | `Arrayify`, `DeArrayify`, `InferArray`, `IsArray`                                                                              |
| Model missing values                              | `Nullable`, `Nullish`, `Optional`, `ToNullable`, `HasNull`, `HasUndefined`, `IsNullable`                                       |
| Check constraints and branch on types             | `Equal`, `Extends`, `Expect`, `Exact`, `IfTrue`, `ToAny`, `IsAny`, `IsNever`, `IsUnknown`, `HasUnknown`, `Label`, `LikeString` |

#### Type checks

TypeScript checks the boolean argument at compile time.
At runtime, each function returns the boolean argument.

Use `primitives` to test type guards with sample values.
The object contains `Object`, `Array`, `Float`, `Number`, `BigInt`, `True`, `False`, `String`, `Closure` and `Function`.

```ts
import {primitives} from "@typesec/the/primitives";
import {isXEqualToY, isXHasUndefined} from "@typesec/the/test";
import type {KeyOf, Optional} from "@typesec/the/type";

type User = {id: number; name: string};
console.log(isXEqualToY<KeyOf<User>, "id" | "name">(true)); // true
console.log(isXHasUndefined<Optional<User>>(true)); // true
console.log(Array.isArray(primitives.Array)); // true
```

### Search the API

Run these commands from the root of the TypeSec repository.
The first command finds entries that contain `cleanup`.
The second command shows the signature and the import path for `array.group`.

```sh
bun packages/bootstrap/bin/typesec api search cleanup --package the
bun packages/bootstrap/bin/typesec api search array.group --package the --json
```
