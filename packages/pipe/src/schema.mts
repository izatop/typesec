import type z from "zod";

import type {ParserStep} from "./interfaces.mjs";
import {parserStep} from "./interfaces.mjs";

/**
 * Turns a Zod schema into a validating first stage.
 *
 * @category pipeline
 */
export function schema<TOutput, TInput = unknown>(schema: z.ZodType<TOutput, TInput>): ParserStep<TInput, TOutput> {
    return Object.assign((value: TInput) => schema.parse(value), {[parserStep]: true as const});
}
