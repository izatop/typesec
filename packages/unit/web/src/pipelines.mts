import {pipeline, schema} from "@typesec/pipe";

import {RequestSchema, ResponseSchema} from "./schema.mts";

/**
 * The first pipeline of every route. It validates the request and the response.
 * Use `inout.isOriginOf` to check that a value is a route pipeline.
 *
 * @category routing
 */
export const inout = pipeline(schema(RequestSchema), schema(ResponseSchema));
/**
 * Adds the first step to a route pipeline.
 *
 * @category routing
 * @see WebUnit.pipe
 */
export const pipe = inout.pipe.bind(inout);
