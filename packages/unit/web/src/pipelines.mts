import {issue, pipeline, schema} from "@typesec/pipe";
import {AssertionException} from "@typesec/the";

import {RequestSchema, ResponseSchema} from "./schema.mts";

/**
 * The first pipeline of every route. It validates the request and the response.
 * Use `inout.isOriginOf` to check that a value is a route pipeline.
 *
 * @category routing
 */
export const inout = pipeline(
    schema(RequestSchema),
    // A `ZodError` means invalid input, but an invalid response is an error of the route.
    issue(
        schema(ResponseSchema),
        (cause) => new AssertionException("The last step of the route did not return a Response", {cause}),
    ),
);
/**
 * Adds the first step to a route pipeline.
 *
 * @category routing
 * @see WebUnit.pipe
 */
export const pipe = inout.pipe.bind(inout);
