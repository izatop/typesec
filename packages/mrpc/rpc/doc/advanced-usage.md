## Advanced usage

### Keep large domains responsive in the editor

Use an object for a small domain. For hundreds of contracts, export a TypeScript `namespace` for each group.
This lets TypeScript resolve individual members on demand and can shorten the wait for query completions
after an edit. This optimization targets the editor. It does not change the query format.

Put each group in its own module, such as `users.mts`:

```ts
import {contract} from "@mrpc/rpc";
import z from "zod";

const User = z.object({id: z.string(), name: z.string()});

export namespace users {
    export const get = contract({input: z.string(), output: User});
    export const list = contract({output: z.array(User)});
}
```

In `domain.mts`, add the groups to the domain. Do not annotate the type of the domain:

```ts
import {domain} from "@mrpc/rpc";

import {users} from "./users.mjs";

export const api = domain("Example", {users});
```

One domain can contain namespaces, objects and single contracts. A namespace has these limits:

- Each value that the namespace exports must be a contract or a nested group. Declare the schemas outside the namespace.
- The name of a contract cannot be a reserved word, such as `delete`. Use another name or an object for this group.
- The runtime or the bundler must compile TypeScript namespaces. Bun compiles them. Tools that only remove the types do not.

When adding a second group, import its named export and pass both groups to
`domain("Example", {users, posts})`. Keep the original property names so query paths stay stable.
Pass the groups directly. A module namespace from `import * as users` can include unrelated exports.

### Preserve schema types in helpers

Use `Schema` from `@mrpc/rpc` to carry the concrete schema through a generic helper.
This works with both Zod and Zod Mini.

```ts
import {contract, type Schema} from "@mrpc/rpc";
import * as z from "zod/mini";

const read = <T extends Schema>(output: T) => contract({output});
const status = read(z.string());
```

The input of `status` is `null`. The output is a string. For a helper that calls `z.parse` or
`z.encode` directly, use a concrete schema or constrain the parameter to `z.core.$ZodType`.
The lighter `Schema` constraint alone does not provide that interface.

### Combine a value and a subscription

The [test protocol](../src/test/ClientTestProtocol.mts) connects the client to a backend in memory.
The backend registers each stream under a unique ID. The client can use each ID once.
The [subscription tests](../src/test/client/Subscription.unit.test.mts) use these local fixtures.

```ts
import {client} from "@mrpc/rpc";

import {ClientTestProtocol} from "./src/test/ClientTestProtocol.mts";
import {TestDomain} from "./src/test/domain.mts";

const api = client(TestDomain, new ClientTestProtocol());
const input = {chars: ["a", "b", "c"], max: 2};
const {strings} = await api.query({strings: {count: ["abc"], generator: [input]}});
console.log(strings.count); // 3
console.log(await Array.fromAsync(strings.generator)); // ["a", "b"]
```
