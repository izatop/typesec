import {wrap} from "@typesec/tracer";

/**
 * Logs runtime shutdown failures under the runtime trace name.
 *
 * @category runtime
 */
export const logger = wrap("runtime");
