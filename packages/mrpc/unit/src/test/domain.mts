import {contract, domain, subscription} from "@mrpc/rpc";
import z from "zod";

const DateCodec = z.codec(z.iso.datetime(), z.date(), {
    decode: (value) => new Date(value),
    encode: (value) => value.toISOString(),
});

export const contracts = {
    text: {
        count: contract({input: z.string().min(1), output: z.number()}),
        letters: contract({input: z.string(), output: subscription(z.string())}),
    },
    nextDay: contract({input: DateCodec, output: DateCodec}),
    record: contract({input: z.string()}),
    region: contract({output: z.string()}),
    fail: contract({
        input: z.enum(["missing", "unpaid", "limited", "unexpected", "schema", "output"]),
        output: z.string(),
    }),
};

export const UnitDomain = domain("RPCUnitTestDomain", contracts);
