import {procedure} from "../procedure.mjs";
import {backend} from "./context.mjs";
import {AsyncContract, AsyncGeneratorContract, StringCountContract} from "./contracts.mjs";
import {TestDomain} from "./domain.mjs";

export const MyBackend = backend(TestDomain, {
    strings: {
        count: procedure(StringCountContract, ({input}) => input.length),
        async: procedure(AsyncContract, async () => Math.random()),
        generator: procedure(AsyncGeneratorContract, async function* ({input: {chars, max}}) {
            yield* chars.slice(0, max);
        }),
    },
});
