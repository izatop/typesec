import {async} from "@typesec/the/async";
import type {Fn} from "@typesec/the/type";

import type {
    CompatiblePattern,
    NarrowByPattern,
    NarrowingStep,
    PatternStep,
    PipeResult,
    RegularStep,
} from "../interfaces.mjs";

/**
 * The untyped step that the `Pipeline` constructor accepts.
 * It takes the input first and the context second.
 * TypeScript cannot resolve the conditional type `Step` until it knows `TContext`, so `pipe` keeps the exact types.
 *
 * @category pipeline
 */
export type ChainStep = Fn<[input: any, context: any], any>;

/** Combines two steps. The second step receives the resolved result of the first one. */
function chain(previous: ChainStep, next: ChainStep): ChainStep {
    return (value, context) => {
        const result = previous(value, context);

        return async.isThenable(result)
            ? Promise.resolve(result).then((resolved) => next(resolved, context))
            : next(result, context);
    };
}

/**
 * A sequence of steps.
 * Use `pipe` to add a step.
 * Use `run` to start the sequence. The steps run synchronously until a step returns a thenable.
 *
 * To create a pipeline, call `pipeline` or `context`: the constructor does not check the step types.
 * Use the class as a type or to recognize a pipeline with `instanceof`.
 *
 * @category pipeline
 * @example value instanceof Pipeline
 * @see pipeline
 */
export class Pipeline<TInput, TOutput, TContext = void> {
    readonly #step: ChainStep;

    /** The pipeline whose `pipe` method created this one. This member is absent for the first pipeline. */
    #parent: Pipeline<any, any, any> | undefined;

    /** Gets the context once per run. This member is absent for pipelines without a context. */
    protected readonly contextFactory: Fn<[], unknown> | undefined;

    /** Validates the result of the last step. This member is absent for pipelines without an output schema. */
    protected readonly output: ChainStep | undefined;

    constructor(step: ChainStep, contextFactory?: Fn<[], unknown>, output?: ChainStep) {
        this.#step = step;
        this.contextFactory = contextFactory;
        this.output = output;
    }

    /**
     * Adds a step to the pipeline.
     * The step receives the result of the previous step and the pipeline context.
     *
     * @category pipeline
     */
    public pipe<TNext>(
        step: RegularStep<Awaited<TOutput>, TNext, TContext>,
    ): Pipeline<TInput, PipeResult<TOutput, TNext>, TContext>;
    public pipe<const TPattern extends object>(
        step: PatternStep<TPattern> & CompatiblePattern<Awaited<TOutput>, TPattern>,
    ): Pipeline<TInput, PipeResult<TOutput, NarrowByPattern<Awaited<TOutput>, TPattern>>, TContext>;
    public pipe<TStepInput, TNext>(
        step: NarrowingStep<Awaited<TOutput>, TStepInput, TNext>,
    ): Pipeline<TInput, PipeResult<TOutput, TNext>, TContext>;
    public pipe(step: ChainStep): Pipeline<TInput, any, TContext> {
        const next = this.create(chain(this.#step, step));
        next.#parent = this;

        return next;
    }

    /**
     * Checks that a value is this pipeline or was created from it with `pipe`.
     * Such a value has the same input, context and output schema.
     * Use it for a pipeline from an untyped source, such as the default export of a loaded module.
     *
     * @category pipeline
     * @example origin.isOriginOf(value) && value.run(input)
     */
    public isOriginOf(value: unknown): value is Pipeline<TInput, any, TContext> {
        let current = value instanceof Pipeline ? value : undefined;

        while (current && current !== this) {
            current = current.#parent;
        }

        return current !== undefined;
    }

    /**
     * Runs the pipeline with a typed input.
     * The pipeline gets the context once for each run.
     * If the pipeline has an output schema, the schema validates the result of the last step.
     *
     * @category pipeline
     */
    public run(value: TInput): TOutput {
        const step = this.output ? chain(this.#step, this.output) : this.#step;
        const context = this.contextFactory?.();

        return (
            async.isThenable(context)
                ? Promise.resolve(context).then((resolved) => step(value, resolved))
                : step(value, context)
        ) as TOutput;
    }

    protected create(step: ChainStep): Pipeline<TInput, any, TContext> {
        return new Pipeline(step, this.contextFactory, this.output);
    }
}

/**
 * A pipeline with a schema for the first step.
 * Its `parse` method accepts unknown input.
 *
 * @category pipeline
 */
export class ParsedPipeline<TInput, TOutput, TContext = void> extends Pipeline<TInput, TOutput, TContext> {
    /**
     * Adds a step and keeps the `parse` method.
     * The step receives the result of the previous step and the pipeline context.
     *
     * @category pipeline
     */
    public override pipe<TNext>(
        step: RegularStep<Awaited<TOutput>, TNext, TContext>,
    ): ParsedPipeline<TInput, PipeResult<TOutput, TNext>, TContext>;
    public override pipe<const TPattern extends object>(
        step: PatternStep<TPattern> & CompatiblePattern<Awaited<TOutput>, TPattern>,
    ): ParsedPipeline<TInput, PipeResult<TOutput, NarrowByPattern<Awaited<TOutput>, TPattern>>, TContext>;
    public override pipe<TStepInput, TNext>(
        step: NarrowingStep<Awaited<TOutput>, TStepInput, TNext>,
    ): ParsedPipeline<TInput, PipeResult<TOutput, TNext>, TContext>;
    public override pipe(step: any): ParsedPipeline<TInput, any, TContext> {
        return super.pipe(step) as ParsedPipeline<TInput, any, TContext>;
    }

    /**
     * Validates unknown input with the root schema and runs the remaining stages.
     *
     * @category pipeline
     */
    public parse(value: unknown): TOutput {
        return this.run(value as TInput);
    }

    protected override create(step: ChainStep): ParsedPipeline<TInput, any, TContext> {
        return new ParsedPipeline(step, this.contextFactory, this.output);
    }
}
