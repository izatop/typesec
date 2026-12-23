import {ParsedPipeline, Pipeline} from "./class/Pipeline.mjs";
import type {DeclaredPipeline, ParsedDeclaredPipeline, ParserStep, Step} from "./interfaces.mjs";
import {parserStep} from "./interfaces.mjs";

/**
 * Creates a pipeline for typed input.
 * To accept unknown input through `parse`, start with `schema`.
 * If the steps need shared dependencies, use `context`.
 *
 * To declare the output before the steps, supply both type arguments or pass a schema as the second argument.
 * The steps can return any intermediate type, but `run` and `parse` require a compatible final result.
 * The output schema validates the result of the last step. The type arguments alone add no runtime check.
 *
 * @category pipeline
 * @example pipeline(schema(z.string())).pipe((value) => value.length)
 * @example pipeline(schema(IdSchema), schema(UserSchema)).pipe((id) => users.get(id))
 * @see context
 */
export function pipeline<TInput, TCurrent, TAccepted, TOutput>(
    step: ParserStep<TInput, TCurrent>,
    output: ParserStep<TAccepted, TOutput>,
): ParsedDeclaredPipeline<TInput, TOutput, void, TCurrent, TAccepted>;
export function pipeline<TInput, TCurrent, TAccepted, TOutput>(
    step: Step<TInput, TCurrent>,
    output: ParserStep<TAccepted, TOutput>,
): DeclaredPipeline<TInput, TOutput, void, TCurrent, TAccepted>;
export function pipeline<TInput, TOutput>(step: ParserStep<TInput, TOutput>): ParsedPipeline<TInput, TOutput>;
export function pipeline<TInput>(): Pipeline<TInput, TInput>;
export function pipeline<TInput, TOutput>(): DeclaredPipeline<TInput, TOutput>;
export function pipeline<TInput, TOutput>(step: Step<TInput, TOutput>): Pipeline<TInput, TOutput>;
export function pipeline(step: Step<any, any> = (value) => value, output?: Step<any, any>): unknown {
    return parserStep in step ? new ParsedPipeline(step, undefined, output) : new Pipeline(step, undefined, output);
}
