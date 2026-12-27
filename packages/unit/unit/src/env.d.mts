import "bun";

import type {ShutdownTimeout} from "./schema.mts";

declare module "bun" {
    interface Env {
        /** Time from the exit signal to the end of the process, for example `50s`. */
        SHUTDOWN_TIMEOUT?: ShutdownTimeout;
    }
}
