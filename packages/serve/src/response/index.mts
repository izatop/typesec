import z from "zod";

/**
 * Converts a value to a JSON response.
 *
 * @category http
 */
const Json = z.any().transform((v) => new Response(JSON.stringify(v), {headers: {"content-type": "application/json"}}));

/**
 * Provides Zod schemas that convert handler results to a `Response`.
 *
 * @category http
 * @example route({app, name}).as(z.pipe(UserType, response.Json)).get(handle)
 */
export const response = {
    Json,
};
