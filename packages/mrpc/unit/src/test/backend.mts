import {contextual, procedure} from "@mrpc/rpc";
import {ApplicationException, NotFoundException, RateLimitException} from "@typesec/the";
import z from "zod";

import {contracts, UnitDomain} from "./domain.mts";

class PaymentRequiredException extends ApplicationException {}

export type TestContext = {region: string};

/** The inputs that the procedure `record` received. */
export const records: string[] = [];

const {use} = procedure;
const define = use<TestContext>();

export const testBackend = contextual<TestContext>()(UnitDomain, {
    text: {
        count: define(contracts.text.count, ({input}) => input.length),
        letters: define(contracts.text.letters, async function* ({input}) {
            yield* input;
        }),
    },
    nextDay: define(contracts.nextDay, ({input}) => new Date(input.getTime() + 86_400_000)),
    record: define(contracts.record, ({input}) => {
        records.push(input);
    }),
    region: define(contracts.region, ({context}) => context.region),
    fail: define(contracts.fail, ({input}) => {
        switch (input) {
            case "missing":
                throw new NotFoundException("secret");
            case "unpaid":
                throw new PaymentRequiredException("secret");
            case "limited":
                throw new RateLimitException("secret", {max: 1, window: "1m", retryAfter: 1500});
            case "schema":
                return z.string().parse(1);
            case "output":
                return 1 as unknown as string;
            case "unexpected":
                throw new Error("secret");
        }
    }),
});
