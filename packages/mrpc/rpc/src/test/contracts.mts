import z from "zod";

import {contract} from "../contract.mjs";
import {subscription} from "../subscription.mjs";

export namespace strings {
    export const async = contract({output: z.number()});
    export const count = contract({input: z.string(), output: z.number()});
    export const generator = contract({
        input: z.object({max: z.int(), chars: z.array(z.string().min(1).max(1))}),
        output: subscription(z.string()),
    });
}
