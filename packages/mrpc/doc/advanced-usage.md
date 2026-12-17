## Advanced usage

### Combine a value and a subscription

The [test protocol](../src/test/ClientTestProtocol.mts) connects the client to a backend in memory.
The backend registers each stream under a unique ID. The client can use each ID once.
The [subscription tests](../src/test/client/Subscription.unit.test.mts) use these local fixtures.

```ts
import {client} from "@typesec/mrpc";

import {ClientTestProtocol} from "./src/test/ClientTestProtocol.mts";
import {TestDomain} from "./src/test/domain.mts";

const api = client(TestDomain, new ClientTestProtocol());
const input = {chars: ["a", "b", "c"], max: 2};
const {strings} = await api.query({strings: {count: ["abc"], generator: [input]}});
console.log(strings.count); // 3
console.log(await Array.fromAsync(strings.generator)); // ["a", "b"]
```
