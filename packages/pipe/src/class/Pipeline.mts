import {async} from "@typesec/the/async";
import type {Fn} from "@typesec/the/type";

import type {
    CompatiblePattern,
    NarrowByPattern,
    ParsedPipeline as ParsedPipelineContract,
    PatternStep,
    Pipeline as PipelineContract,
    PipeResult,
    RegularStep,
} from "../interfaces.mjs";

/**
 * The internal step signature takes the input first and the context second. TypeScript cannot resolve the
 * conditional type `Step` until it knows `TContext`. The public overloads keep the exact types.
 */
type ChainStep = Fn<[input: any, context: any], any>;

/**
 * Runs the steps of a typed pipeline synchronously until a step returns a thenable.
 *
 * @category pipeline
 */
export class Pipeline<TInput, TOutput, TContext = void> implements PipelineContract<TInput, TOutput, TContext> {
    readonly #step: ChainStep;

    /** Gets the context once per run. This member is absent for pipelines without a context. */
    protected readonly contextFactory: Fn<[], unknown> | undefined;

    constructor(step: ChainStep, contextFactory?: Fn<[], unknown>) {
        this.#step = step;
        this.contextFactory = contextFactory;
    }

    /**
     * Adds a step to the pipeline.
     * The step receives the result of the previous step and the pipeline context.
     *
     * @category pipeline
     */
    public pipe<TNext>(
        step: RegularStep<Awaited<TOutput>, TNext, TContext>,
    ): PipelineContract<TInput, PipeResult<TOutput, TNext>, TContext>;
    public pipe<const TPattern extends object>(
        step: PatternStep<TPattern> & CompatiblePattern<Awaited<TOutput>, TPattern>,
    ): PipelineContract<TInput, PipeResult<TOutput, NarrowByPattern<Awaited<TOutput>, TPattern>>, TContext>;
    public pipe(step: ChainStep): PipelineContract<TInput, any, TContext> {
        const previous = this.#step;

        return this.create((value, context) => {
            const result = previous(value, context);

            return async.isThenable(result)
                ? Promise.resolve(result).then((resolved) => step(resolved, context))
                : step(result, context);
        });
    }

    /**
     * Runs the pipeline with a typed input.
     * The pipeline gets the context once for each run.
     *
     * @category pipeline
     */
    public run(value: TInput): TOutput {
        const context = this.contextFactory?.();

        return (
            async.isThenable(context)
                ? Promise.resolve(context).then((resolved) => this.#step(value, resolved))
                : this.#step(value, context)
        ) as TOutput;
    }

    protected create(step: ChainStep): PipelineContract<TInput, any, TContext> {
        return new Pipeline(step, this.contextFactory);
    }
}

/**
 * A pipeline that starts with a schema.
 * The `parse` method accepts input of type `unknown`.
 *
 * @category pipeline
 */
export class ParsedPipeline<TInput, TOutput, TContext = void> extends Pipeline<TInput, TOutput, TContext> {
    /**
     * Validates unknown input with the root schema and runs the remaining stages.
     *
     * @category pipeline
     */
    public parse(value: unknown): TOutput {
        return this.run(value as TInput);
    }

    protected override create(step: ChainStep): ParsedPipelineContract<TInput, any, TContext> {
        return new ParsedPipeline(step, this.contextFactory) as unknown as ParsedPipelineContract<
            TInput,
            any,
            TContext
        >;
    }
}
