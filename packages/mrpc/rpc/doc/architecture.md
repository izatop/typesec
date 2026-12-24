## Architecture and concepts

A query can return values and streams together. Each subscription handler yields decoded values.
The backend encodes each item and the client validates it on demand. Use a Zod codec if the
wire type differs from the handler type.

### Transport

For ordinary queries over HTTP, use `ClientFetchProtocol` on the client and
[`@mrpc/unit`](../../unit/README.md) on the server.

For subscriptions or another transport, supply an application protocol to `client(text, protocol)`.
MRPC defines two interfaces and leaves delivery to the application.

- On the backend, pass `register` to `server.execute(context, query, register)`. The callback receives each
  encoded iterator and returns an opaque string ID. The result contains the ID at the same path
  as the subscription field.
- On the client, implement `IClientProtocol.subscribe(id)` to return an `AsyncIterable` of encoded
  items. The client decodes each item using the contract. The protocol controls how the stream
  opens, delivers items and releases resources when the consumer stops.
