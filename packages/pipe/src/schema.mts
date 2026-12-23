import type z from "zod";

import type {ParserStep} from "./interfaces.mjs";
import {parserStep} from "./interfaces.mjs";

/**
 * Creates a step that validates a value with a Zod schema.
 * As the first step, it gives the pipeline a `parse` method. After other steps, it narrows the current value.
 *
 * @category pipeline
 */
export function schema<TOutput, TInput = unknown>(schema: z.ZodType<TOutput, TInput>): ParserStep<TInput, TOutput> {
    return Object.assign((value: TInput) => schema.parse(value), {[parserStep]: true as const});
}
