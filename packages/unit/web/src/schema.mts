import {object} from "@typesec/the";
import type {BunRequest} from "bun";
import z from "zod";

/**
 * Checks that a value is a `Request` that `Bun.serve` passed to a route.
 * Such a request has `cookies`. The schema rejects a request created with `new Request`.
 *
 * @category unit
 */
export const RequestSchema = z.instanceof(Request).refine((value): value is BunRequest => object.has(value, "cookies"));

/**
 * Checks that a value is a `Response`.
 *
 * @category unit
 */
export const ResponseSchema = z.instanceof(Response);
