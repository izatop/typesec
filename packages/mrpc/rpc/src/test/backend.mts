import {procedure} from "../procedure.mjs";
import {backend} from "./context.mjs";
import {strings} from "./contracts.mjs";
import {TestDomain} from "./domain.mjs";

export const MyBackend = backend(TestDomain, {
    strings: {
        count: procedure(strings.count, ({input}) => input.length),
        async: procedure(strings.async, async () => Math.random()),
        generator: procedure(strings.generator, async function* ({input: {chars, max}}) {
            yield* chars.slice(0, max);
        }),
    },
});
