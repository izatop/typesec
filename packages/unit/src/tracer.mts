import {wrap} from "@typesec/tracer";

/**
 * The tracer for the protocol layer.
 * It uses the tag `unit`.
 *
 * @category tracing
 */
export const tracer = wrap("unit");
