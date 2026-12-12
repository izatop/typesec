import {identify} from "@typesec/the/object";

import {tracer} from "../tracer.mjs";
import type {RuntimeController} from "./controller/RuntimeController.mjs";
import {type Task} from "./interfaces.mjs";
import {runtime} from "./runtime.mjs";

/**
 * Runs a task through `runtime.run` with tracing.
 * Outside a controller, the function first waits for eager services.
 * It keeps the current controller open and closes a controller that you supply.
 *
 * @category runtime
 */
export function run<R>(task: Task<R>, withContext?: RuntimeController): Promise<R> {
    tracer.log("run( <%s> ): *", identify(task));

    return runtime.run(task, withContext);
}
