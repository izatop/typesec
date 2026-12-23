import z from "zod";

/**
 * Checks that a value is a `Request`.
 *
 * @category unit
 */
export const RequestSchema = z.instanceof(Request);
