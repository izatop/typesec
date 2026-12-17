# MRPC subscriptions

A query can return values and streams together. Each subscription handler yields decoded values.
The backend encodes each item and the client validates it on demand. Use a Zod codec if the
wire type differs from the handler type.

```ts
import {backend, contract, domain, procedure, subscription} from "@typesec/mrpc";
import z from "zod";

const letters = contract({input: z.string(), output: subscription(z.string())});
const text = domain("Text", {letters});
const server = backend(text, {
    letters: procedure(letters, async function* ({input}) {
        yield* input;
    }),
});

const result = await server.query(undefined, {letters: ["abc"]});
for await (const letter of result.letters) {
    console.log(letter);
}
```

## Transport

The example uses the backend in process. For remote calls, supply an application protocol to
`client(text, protocol)`. MRPC defines two interfaces and leaves delivery to the application.

- On the backend, pass `register` to `server.execute(context, query, register)`. It receives each
  encoded iterator and returns an opaque string ID. The result contains the ID at the same path
  as the subscription field.
- On the client, implement `IClientProtocol.subscribe(id)` to return an `AsyncIterable` of encoded
  items. The client decodes each item using the contract. The protocol controls how the stream
  opens, delivers items and releases resources when the consumer stops.

[ClientTestProtocol](src/test/ClientTestProtocol.mts) connects both sides in memory.
`ClientFetchProtocol` supports ordinary queries only.
