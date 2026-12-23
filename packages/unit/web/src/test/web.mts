import {unit} from "@typesec/unit";

import indexer from "./routes/@indexer.mts";
import {WebTestUnit} from "./WebTestUnit.mts";

/** The unit that the test routes belong to. */
export const web = unit(WebTestUnit, {indexer, environment: {}, statuses: {PaymentRequiredException: 402}});
