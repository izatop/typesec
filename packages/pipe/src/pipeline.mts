import {ParsedPipeline, Pipeline} from "./class/Pipeline.mjs";
import type {
    ParsedPipeline as ParsedPipelineContract,
    ParserStep,
    Pipeline as PipelineContract,
    Step,
} from "./interfaces.mjs";
import {parserStep} from "./interfaces.mjs";

/**
 * Creates a pipeline for typed input.
 * To accept unknown input through `parse`, start with `schema`.
 * If the steps need shared dependencies, use `context`.
 *
 * @category pipeline
 * @example pipeline(schema(z.string())).pipe((value) => value.length)
 * @see context
 */
export function pipeline<TInput, TOutput>(step: ParserStep<TInput, TOutput>): ParsedPipelineContract<TInput, TOutput>;
export function pipeline<TInput>(): PipelineContract<TInput, TInput>;
export function pipeline<TInput, TOutput>(): PipelineContract<TInput, TOutput>;
export function pipeline<TInput, TOutput>(step: Step<TInput, TOutput>): PipelineContract<TInput, TOutput>;
export function pipeline(step: Step<any, any> = (value) => value): PipelineContract<any, any> {
    return parserStep in step ? new ParsedPipeline(step) : new Pipeline(step);
}
