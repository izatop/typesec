## Quick start

Create a hook for the procedures that a component needs. The hook accepts only these procedures.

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

- Call `useCount.lazy()` to send the last query again. The component keeps the previous result until the new one is ready.
- Call `useCount.update()` to send the last query again and suspend the component.
- Set `reloadTimeout` in the options of `createQuery` to send the query at an interval while a component uses the hook.

### Limits

A hook has one result for all components. If two components use one hook with different queries, both show the same
result. Create a separate hook for each independent query.
