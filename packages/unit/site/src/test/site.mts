import {unit} from "@typesec/unit";

import indexer from "./routes/@indexer.mts";
import {SiteTestUnit} from "./SiteTestUnit.mts";

/** The unit that the test routes belong to. */
export const site = unit(SiteTestUnit, {indexer, environment: {}});
