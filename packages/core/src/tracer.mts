import {wrap} from "@typesec/tracer";

/**
 * The tracer for the core runtime.
 * It uses the tag `core`.
 *
 * @category tracing
 */
export const tracer = wrap("core");
