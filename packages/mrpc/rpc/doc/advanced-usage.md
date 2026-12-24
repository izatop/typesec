## Advanced usage

### Keep large domains responsive in the editor

Export the groups together in a module such as `groups.mts`. Every value export becomes
a key in the domain. Keep unrelated values in other modules.

```ts
import {contract} from "@mrpc/rpc";
import z from "zod";

export const text = {
    count: contract({input: z.string(), output: z.number()}),
};
export const math = {
    double: contract({input: z.number(), output: z.number()}),
};
```

In `domain.mts`, import the module as a namespace and annotate the domain. This lets
TypeScript resolve a selected group without inferring the entire tree at each call site.

```ts
import {type Domain, domain} from "@mrpc/rpc";

import * as groups from "./groups.mjs";

export const api: Domain<"Example", typeof groups> = domain("Example", groups);
```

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
