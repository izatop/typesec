import {unit} from "@typesec/unit";

import indexer from "./routes/@indexer.mts";
import {RPCTestUnit} from "./RPCTestUnit.mts";

/** The unit that the test routes belong to. */
export const rpc = unit(RPCTestUnit, {indexer, environment: {}, statuses: {PaymentRequiredException: 402}});
