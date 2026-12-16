# @typesec/the

This package provides TypeScript functions for data processing, input checks and resource management.

The example shows two ways to select orders for each customer.

- To keep all orders for each customer, use `array.group`.
- To keep only the last order for each customer, use `array.map`.

```ts
import {array} from "@typesec/the";

const orders = [
    {customer: "Ada", id: 1},
    {customer: "Lin", id: 2},
    {customer: "Ada", id: 3},
];

const byCustomer = array.group(orders, (order) => order.customer);
const latest = array.map(orders, (order) => order.customer);

console.log(byCustomer.get("Ada")?.length); // 2
console.log(latest.get("Ada")?.id); // 3
console.log(array.uniq(orders, (order) => order.customer).join(", ")); // Ada, Lin
```

## Function catalog

Each example is a separate TypeScript module. You can run each example independently.

The table shows the import paths relative to `@typesec/the`.
For example, use `import {ttl} from "@typesec/the/ttl"` for `/ttl`.

- For modules in the second column, you can also import named exports from `@typesec/the`.
- For modules in the third column, use the full path to the module.

| Task                                                    | Module or package root          | Module only          |
| ------------------------------------------------------- | ------------------------------- | -------------------- |
| [Group and transform data](#arrays-and-objects)         | `/array`, `/object`             |                      |
| [Compose functions](#functions)                         | `/fn`                           |                      |
| [Validate input](#guards-and-assertions)                | `/assert`, `/errors`            | `/guard`, `/blank`   |
| [Convert values](#numbers-strings-and-bytes)            | `/numbers`, `/string`           | `/bytes`             |
| [Calculate expiration times](#dates-and-durations)      |                                 | `/date`, `/ttl`      |
| [Check configuration](#environment)                     | `/env`                          |                      |
| [Run and coordinate work](#tasks-and-promises)          | `/task`                         | `/async`             |
| [Cache or assign a value](#references-and-constructors) |                                 | `/async`, `/classes` |
| [Subscribe to events](#events)                          | `/dispatcher`                   |                      |
| [Release resources](#resource-cleanup)                  |                                 | `/disposable`        |
| [Check types and test guards](#types-and-testing)       | `/type`, `/test`, `/primitives` |                      |

## Arrays and objects

### Arrays

| Function                   | Result                                                                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `array.uniq(values, map?)` | The result contains each value once, in the order of its first occurrence. If you supply `map`, the result contains only the unique values that `map` returns.         |
| `array.group(values, by)`  | Each key in the `Map` has an array of all items with that key. The items stay in input order.                                                                          |
| `array.map(values, by)`    | Each key in the `Map` has only the last item with that key.                                                                                                            |
| `array.arraify(value)`     | If the input is an array, the function returns it unchanged. Otherwise, it returns an array that contains the input.                                                   |
| `array.dearraify(value)`   | For an array, the function returns the first item or `undefined` if the array is empty. For other inputs, it returns the input unchanged.                              |
| `array.async.shift(input)` | The function waits for the array and returns the first item. It does not remove the item. The input can be an array, a promise or a function that supplies either one. |

### Objects

The default export of `@typesec/the/object` is `object`.
You can also import each function by name, except `object.is` and `object.isPlain`.

| Function                       | Purpose                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `object.pick`                  | Copy only the specified properties to a new object.                                                           |
| `object.omit`                  | Copy all properties except the specified properties to a new object.                                          |
| `object.drop`                  | Copy only the properties whose values do not equal the specified value.                                       |
| `object.override`              | Combine two objects into a new object. For duplicate keys, the second object supplies the value.              |
| `object.assign`                | Copy properties from the second object into the first object. This changes the first object.                  |
| `object.key`                   | Get the specified key. If the key does not exist, the function throws an exception.                           |
| `object.prop`                  | Get the value of the specified property.                                                                      |
| `object.has`                   | Check that the object has all specified keys. This check narrows the object type.                             |
| `object.hasKeyOf`              | Check that a key exists in the object. This check narrows the key type.                                       |
| `object.hasKeyListOf`          | Check that all keys in a list exist in the object. This check narrows the type of the list.                   |
| `object.keys`                  | Get the own keys of the object. You can select string keys or symbol keys.                                    |
| `object.values`                | Get the values of the enumerable own properties that have string keys.                                        |
| `object.toEntries`             | Convert a record to an array of typed key and value pairs.                                                    |
| `object.fromEntries`           | Make a record from an array of key and value pairs.                                                           |
| `object.reverseEntries`        | Restore a record of a specified type from its entries.                                                        |
| `object.fromAsyncEntries`      | Make a record from entries that contain promises. The function waits for each value.                          |
| `object.isNull`                | Check if the value is `null`.                                                                                 |
| `object.isObject`, `object.is` | Check if the value is an object. Both functions exclude `null` and arrays.                                    |
| `object.isPlain`               | Check if the value is a plain object.                                                                         |
| `object.identify`              | Get a name from a string, an `id`, a `name` or a constructor. If necessary, the function uses a default name. |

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

## Functions

| Function           | Purpose                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fn.is`            | Compare the result of `typeof` with the specified type.                                                                                             |
| `fn.isConstructor` | Check whether the value supports `new` without calling it. Regular functions can also be constructors.                                              |
| `fn.isInstance`    | Check if the value is an object or an array. The check excludes `null`.                                                                             |
| `fn.isWeakKey`     | Check if a value can be a `WeakMap` key. Objects, functions and symbols outside the global symbol registry qualify.                                 |
| `fn.isNullable`    | Check if the value is `null`.                                                                                                                       |
| `fn.isNullish`     | Check if the value is `null` or `undefined`.                                                                                                        |
| `fn.truify`        | Check if the value converts to `true`.                                                                                                              |
| `fn.when`          | Select a value or a callback. If the input converts to `true`, the first callback receives the input. Otherwise, the function uses the alternative. |
| `fn.stub`          | Create a function that ignores its arguments and returns a fixed value. An omitted, `null` or `undefined` value yields `undefined`.                 |
| `fn.fnify`         | Convert a value to a function that returns the value. If the input is a function, it stays unchanged.                                               |
| `fn.defnify`       | Call a function without arguments. If the input is not a function, the result is the input.                                                         |
| `fn.invoke`        | Call a function with the specified arguments. If the input is not a function, the result is the input.                                              |
| `fn.combine`       | Make a function that sends the result of the first function to the second function.                                                                 |
| `fn.once`          | Store the result for subsequent calls to the same source function. If the result is `null` or `undefined`, the next call runs the function again.   |
| `fn.arrow`         | Make a named function that passes its arguments to the original function.                                                                           |
| `fn.named`         | Make a named function or a named subclass.                                                                                                          |
| `fn.construct`     | Make an instance from a class or from the constructor of an existing instance.                                                                      |
| `fn.isThrow`       | Check if a callback throws an exception during the call.                                                                                            |
| `fn.isNotThrow`    | Check if a callback returns without a synchronous exception.                                                                                        |
| `fn.toStringValue` | Convert a value to text for diagnostics. The function can process dates, big integers and objects with circular references.                         |

You can also import the following functions by name.

- For type checks, use `is`, `isConstructor`, `isInstance`, `isWeakKey`, `isNullable`, `isNullish`, `truify`.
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

## Guards and assertions

Use `guard.make<T>` to convert a function that returns a boolean into a type guard.
The function must check all requirements of `T`.
You can also import `make` by name.

### Blank values

`isBlank` returns `true` for the following inputs.

- `null` or `undefined`
- An empty string
- An empty array or an array that contains only empty slots or `undefined`
- An object other than an array that has no enumerable own properties with string keys

A string that contains only spaces is not blank.
The values `0` and `false` are not blank.

### Exceptions

If a check succeeds, `assert` and `assert.validate` narrow the type of the input.
If a check fails, the type of exception depends on the second argument.

If you supply a message, `assert` throws `AssertionException`.
For the same message, `assert.validate` throws `ValidationException`.

You can also supply an error or a function that returns an error.
Both checks throw the error that you supply.
The checks call the function only if the check fails.

`ApplicationException` extends `Error`.
`AssertionException`, `ValidationException` and `NotFoundException` extend `ApplicationException`.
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

## Numbers, strings and bytes

| Function                            | Purpose                                                                                                        |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `numbers.isUnsafe`                  | Check if the type is `number`. This check includes `NaN`.                                                      |
| `numbers.is`                        | Check for a number other than `NaN`. This check includes positive and negative infinity.                       |
| `numbers.isFinite`                  | Check for a finite number.                                                                                     |
| `numbers.isInt`                     | Check for a safe integer.                                                                                      |
| `numbers.gt`, `numbers.gte`         | Check if a number is greater than a limit. Only `gte` includes the limit.                                      |
| `numbers.lt`, `numbers.lte`         | Check if a number is less than a limit. Only `lte` includes the limit.                                         |
| `numbers.toFinite(value, fallback)` | Convert a number or a numeric string to a finite number. If conversion fails, the function returns `fallback`. |
| `numbers.random(min, max)`          | Get a random integer. The range includes both limits.                                                          |
| `string.cmp`                        | Compare two strings without regard to letter case. Either input can be `null`.                                 |
| `string.lower`                      | Convert a string to lowercase.                                                                                 |
| `string.upper`                      | Convert a string to uppercase.                                                                                 |
| `bytes.size(unit, amount = 1)`      | Convert the specified quantity to bytes. Each unit is 1024 times the size of the previous unit.                |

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

## Dates and durations

Use `date` to add time to a date or subtract time from a date.
Use `ttl` to specify a duration.
The name `dateUtils` is deprecated.

The unit names are case-sensitive. For example, `+1d` adds one day to a date.
The duration `1D` is 24 hours.

| Input              | Format                        | Units                                   | Month and year                   |
| ------------------ | ----------------------------- | --------------------------------------- | -------------------------------- |
| Date expression    | A sign, an integer and a unit | `s`, `m`, `h`, `d`, `M`, `Y`            | Calendar month and calendar year |
| Time to live (TTL) | A positive integer and a unit | `ms`, `s`, `m`, `h`, `D`, `W`, `M`, `Y` | 30 days and 360 days             |

| Function             | Purpose                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `date.now`           | Apply an expression to the current date and time.                                                |
| `date.shift`         | Apply an expression to a copy of the date. The original date stays unchanged.                    |
| `date.apply`         | Change the original date.                                                                        |
| `date.format`        | Make an expression from a sign, a number and a unit.                                             |
| `date.isWith`        | Check the syntax of an expression.                                                               |
| `date.assertWith`    | Check the syntax of an expression. If the syntax is incorrect, the function throws an exception. |
| `date.is`            | Check if the value is a `Date` instance.                                                         |
| `date.valid`         | Check if the value is a `Date` instance with a valid time.                                       |
| `date.fromTimestamp` | Convert Unix time in seconds to a `Date`.                                                        |
| `date.toTimestamp`   | Convert a `Date` or a time in milliseconds to Unix time in whole seconds.                        |
| `ttl.parseString`    | Convert a TTL string to milliseconds.                                                            |
| `ttl.parse`          | Convert a TTL string to milliseconds or keep a number of milliseconds unchanged.                 |
| `ttl.toSeconds`      | Convert a duration to seconds. The function rounds the result down.                              |
| `ttl.toMinutes`      | Convert a duration to minutes. The function rounds the result down.                              |
| `ttl.asSeconds`      | Make a TTL string from a number of seconds.                                                      |
| `ttl.toDate`         | Add a duration to the current time to get the expiration date.                                   |

```ts
import {date} from "@typesec/the/date";
import {ttl} from "@typesec/the/ttl";

const start = date.fromTimestamp(0);
const end = date.shift(start, "+1d");
console.log(date.toTimestamp(end)); // 86400
console.log(ttl.toSeconds("1D")); // 86400
console.log(ttl.parse("30m")); // 1800000
```

## Environment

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

## Tasks and promises

### Task results

| Function        | Purpose                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `task.all`      | Wait for all results. The result tuple keeps the type of each value.                                 |
| `task.settle`   | Get an object that contains the status and the result or the reason for rejection.                   |
| `task.tolerant` | Wait for a promise. The function ignores the result and any rejection.                               |
| `task.run`      | Run a task with optional arguments. The function releases the resource before it returns the result. |

For `task.run`, supply the arguments as a tuple or as a function that returns a tuple.

### Asynchronous input

| Function                         | Check                                                     |
| -------------------------------- | --------------------------------------------------------- |
| `async.isPromise`                | Is the value an instance of `Promise`?                    |
| `async.isPromiseLike`            | Does the object have a `then` method?                     |
| `async.isThenable`               | Is the value a promise or an object with a `then` method? |
| `async.isAsyncFunction`          | Is the value an asynchronous function?                    |
| `async.isAsyncGeneratorFunction` | Is the value an asynchronous generator function?          |
| `async.isAsyncGenerator`         | Is the value an asynchronous generator object?            |

### Time limits

Specify the time limit for `DeadlineTimeout` in milliseconds.
If the time limit expires, the returned promise rejects.
The original operation continues.

| Method                       | Purpose                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| `DeadlineTimeout.race`       | Set a time limit for one promise.                                                                        |
| `DeadlineTimeout.allSettled` | Set one time limit for all promises. The results include individual rejections and keep the input order. |

```ts
import {DeadlineTimeout} from "@typesec/the/async";
import {task} from "@typesec/the/task";

const deadline = new DeadlineTimeout(1000); // milliseconds
const result = await task.settle(deadline.race(Promise.resolve(42)));
console.log(result.status); // fulfilled
```

## References and constructors

Use `Ref` to share the result of a function between callers.
Use `ReadonlyRef` to assign a value only once.

### Ref

If you supply a factory, the first call to `Ref.ensure` starts it.
Without a factory, set a value with `Ref.replace` before calling `Ref.ensure`.
If the factory returns a promise, all callers share the same pending promise.
The reference stores the result or the error.
After a failure, subsequent calls throw the stored error.

| Member                      | Purpose                                                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `Ref.ensure`, `Ref.persist` | Get the stored value or the pending promise. Both methods start the factory if the reference is empty.            |
| `Ref.ref`                   | Read the current state without a call to the factory.                                                             |
| `Ref.persisted`             | Check if the reference contains a pending promise or a result.                                                    |
| `Ref.update`                | Call the factory again. If you supply a state, the method stores that state without a call to the factory.        |
| `Ref.replace`               | Replace the current value with a new value or promise. The result of an earlier promise cannot change this value. |
| `Ref.reset`                 | Clear the cache without cancelling pending work or starting the factory.                                          |

### ReadonlyRef

Do not assign `undefined` to a `ReadonlyRef`.
A second assignment throws an exception.
Disposal clears the reference. It does not release the resource in the reference.

| Member                 | Purpose                                                                         |
| ---------------------- | ------------------------------------------------------------------------------- |
| `ReadonlyRef.assign`   | Store the value. The method returns the same reference with a narrower type.    |
| `ReadonlyRef.use`      | Store the value. The method returns the value.                                  |
| `ReadonlyRef.has`      | Check if the reference contains a value. This check narrows the reference type. |
| `ReadonlyRef.value`    | Read the value. An empty reference returns `undefined`.                         |
| `ReadonlyRef.disposed` | Check if disposal is complete.                                                  |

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

### Constructors

Use `ctor.satisfies<P>()(target)` to check that a constructor has the static members in `P`.
TypeScript checks the members at compile time.
The function returns the original constructor with its inferred type.

## Events

For each event name, specify the argument types in a tuple.
`Dispatcher` uses this tuple to check the listener arguments at compile time.

| Method              | Purpose                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Dispatcher.on`     | Add a listener. The method returns the dispatcher.                                                                                                  |
| `Dispatcher.once`   | Add a listener for one event occurrence. The method returns the dispatcher.                                                                         |
| `Dispatcher.listen` | Add a listener. The method returns a function that removes the listener.                                                                            |
| `Dispatcher.fire`   | Call the listeners with the event arguments. The dispatcher does not wait for promises.                                                             |
| `Dispatcher.off`    | Remove a specified listener. With only an event name, the method removes all listeners for that event. Without arguments, it removes all listeners. |

To remove a listener at the end of a scope, use `using` with the result of `Dispatcher.listen`.
To remove the listener earlier, call the function directly.

```ts
import {Dispatcher} from "@typesec/the/dispatcher";

using events = new Dispatcher<{progress: [number]}>();
const seen: number[] = [];
const unsubscribe = events.listen("progress", (value) => {
    seen.push(value);
});
events.fire("progress", 25);
unsubscribe();
events.fire("progress", 50);
console.log(seen.join(", ")); // 25
```

## Resource cleanup

| Function                | Purpose                                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `toDisposable`          | Make a resource for `using` from a synchronous cleanup function.                                                                         |
| `toAsyncDisposable`     | Make a resource for `await using` from a cleanup function that can return a promise.                                                     |
| `withDisposable`        | Add a synchronous cleanup function to an object or a function.                                                                           |
| `withDisposablePending` | Put a value in a promise that has a cleanup function.                                                                                    |
| `isDisposable`          | Check for the `Symbol.dispose` property.                                                                                                 |
| `isAsyncDisposable`     | Check for the `Symbol.asyncDispose` property.                                                                                            |
| `isAnyDisposable`       | Check for either the `Symbol.dispose` or the `Symbol.asyncDispose` property.                                                             |
| `dispose`               | Release a resource. If both methods exist, the function uses `Symbol.asyncDispose`. If neither method exists, the function does nothing. |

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

## Types and testing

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

### Type checks

TypeScript checks the boolean argument at compile time.
At runtime, each function returns the boolean argument.

| Function              | Check                                                         |
| --------------------- | ------------------------------------------------------------- |
| `isXEqualToY<X, Y>`   | Are `X` and `Y` the same type?                                |
| `isXExtendsOfY<X, Y>` | Can you assign a value of type `X` to a variable of type `Y`? |
| `isXHasNull<X>`       | Does `X` permit `null`?                                       |
| `isXHasUndefined<X>`  | Does `X` permit `undefined`?                                  |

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

## Search the API

Run these commands from the root of the TypeSec repository.
The first command finds entries that contain `cleanup`.
The second command shows the signature and the import path for `array.group`.

```sh
bun packages/bootstrap/bin/typesec api search cleanup --package the
bun packages/bootstrap/bin/typesec api search array.group --package the --json
```
