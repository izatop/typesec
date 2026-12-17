## Quick start

Run a subscription in the same process as the backend. The loop prints each letter on a separate line.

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
