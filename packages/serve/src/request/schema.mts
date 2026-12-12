import type {BunRequest} from "bun";
import z from "zod";

import {ReuseRequest} from "./ReuseRequest.mjs";

/**
 * Makes the request body available for multiple reads.
 *
 * @category http
 */
const Preflight = z.instanceof(Request).transform((request) => ReuseRequest.factory(request as BunRequest));

const PreflightJson = Preflight.refine(
    ({request: {headers}}) => headers.get("content-type")?.startsWith("application/json") === true,
);

/**
 * Parses a JSON body.
 *
 * @category http
 */
const Json = PreflightJson.transform<unknown>((r) => r.json());

/**
 * Reads a JSON-typed body as text.
 *
 * @category http
 */
const Text = PreflightJson.transform<string>((r) => r.text());

/**
 * Provides Zod schemas for request bodies.
 * `Preflight` returns a request that supports multiple reads.
 * `Json` and `Text` require a JSON content type.
 * Use these schemas with `Router.use`.
 *
 * @category http
 * @example route({app, name}).use({body: useBody(request.Json.pipe(UserType))})
 */
export const request = {
    Json,
    Text,
    Preflight,
};
