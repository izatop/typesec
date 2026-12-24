import z from "zod";

import type {Schema} from "./interfaces.mjs";

/**
 * Checks a wire value and converts it to the output type of the schema.
 *
 * @category rpc
 */
export function decode<T extends Schema>(schema: T, value: unknown): z.output<T> {
    return z.parse(schema as Schema as z.core.$ZodType, value) as z.output<T>;
}

/**
 * Checks a value of the output type and converts it to the wire type of the schema.
 *
 * @category rpc
 */
export function encode<T extends Schema>(schema: T, value: z.output<T>): z.input<T> {
    return z.encode(schema as Schema as z.core.$ZodType, value) as z.input<T>;
}
