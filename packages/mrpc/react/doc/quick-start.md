## Quick start

Create a hook for the procedures that a component needs. The shape selects the procedures for TypeScript. Supply their inputs when calling the hook.

```tsx
import {createQuery} from "@mrpc/react";
import {client, ClientFetchProtocol, contract, domain} from "@mrpc/rpc";
import {Suspense} from "react";
import z from "zod";

const count = contract({input: z.string(), output: z.number()});
const text = domain("Text", {count});
const api = client(text, new ClientFetchProtocol("/rpc"));

const useCount = createQuery(api, {count: []});

function Count({value}: {value: string}) {
    const {count} = useCount({count: [value]});

    return <output>{count}</output>;
}

export function App() {
    return (
        <Suspense fallback="Loading">
            <Count value="abc" />
        </Suspense>
    );
}
```

React shows `Loading` until the first result is ready. Put an error boundary around the component to handle
a failed first query.

### Load the result again

- Call `useCount.lazy()` to refresh in the background. A failed background call keeps the previous result.
- Call `useCount.update()` to refresh in the foreground and suspend the component.
- Both methods default to the query from the initial load or the latest foreground update.
  After a background change, pass the desired query explicitly, for example `useCount.lazy({count: ["xyz"]})`.
- Set `reloadTimeout` in the options of `createQuery` to send the query at an interval while a component uses the hook.

### Limits

A hook has one result for all components. If two components use one hook with different queries, both show the same
result. Create a separate hook for each independent query.
