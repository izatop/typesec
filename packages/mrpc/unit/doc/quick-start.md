## Quick start

The unit finds the RPC endpoints in route files, as `WebUnit` does. This example answers MRPC queries at `/rpc`.

1. Create the indexer in `routes/@indexer.mts`:

    ```ts
    import {index} from "@typesec/unit";

    export default index(import.meta);
    ```

2. Create the unit in `unit.mts`:

    ```ts
    import {RPCUnit} from "@mrpc/unit";
    import {unit} from "@typesec/unit";

    import indexer from "./routes/@indexer.mjs";

    export const rpc = unit(RPCUnit, {indexer, environment: {}});
    ```

3. Export the endpoint from `routes/rpc/@post.mts`. The second argument creates the context of the procedures:

    ```ts
    import {backend, contract, domain, procedure} from "@mrpc/rpc";
    import z from "zod";

    import {rpc} from "../../unit.mjs";

    const count = contract({input: z.string(), output: z.number()});
    const text = domain("Text", {count});
    const server = backend(text, {count: procedure(count, ({input}) => input.length)});

    export default rpc.serve(server, () => undefined);
    ```

A client with `new ClientFetchProtocol("/rpc")` gets `{count: 3}` for the query `{count: ["abc"]}`.
In an application, put the domain in a module that the client can also import.
