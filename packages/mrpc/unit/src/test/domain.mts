import {contract, domain, subscription} from "@mrpc/rpc";
import z from "zod";

const DateCodec = z.codec(z.iso.datetime(), z.date(), {
    decode: (value) => new Date(value),
    encode: (value) => value.toISOString(),
});

export namespace contracts {
    export namespace text {
        export const count = contract({input: z.string().min(1), output: z.number()});
        export const letters = contract({input: z.string(), output: subscription(z.string())});
    }

    export const nextDay = contract({input: DateCodec, output: DateCodec});
    export const record = contract({input: z.string()});
    export const region = contract({output: z.string()});
    export const fail = contract({
        input: z.enum(["missing", "unpaid", "limited", "unexpected", "schema", "output"]),
        output: z.string(),
    });
}

export const UnitDomain = domain("RPCUnitTestDomain", contracts);
