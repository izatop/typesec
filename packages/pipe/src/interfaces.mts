import type {Fnify} from "@typesec/the/type";

import type {Transitions} from "./class/Transitions.mjs";

/**
 * A function that converts the input of a pipeline step to its output.
 * If the pipeline has a context, the function receives it as a second argument.
 * Without a context, the function takes only the input.
 *
 * @category pipeline
 */
export type Step<TInput, TOutput, TContext = void> = [TContext] extends [void]
    ? (input: TInput) => TOutput
    : (input: TInput, context: TContext) => TOutput;

/**
 * The pipeline result type.
 * The first step that returns a thenable makes the remaining results asynchronous.
 *
 * @category pipeline
 */
export type PipeResult<TCurrent, TNext> = TCurrent extends PromiseLike<unknown> ? Promise<Awaited<TNext>> : TNext;

/**
 * Identifies a step that validates unknown input.
 * This step gives the pipeline a `parse` method.
 *
 * @category pipeline
 */
export const parserStep = Symbol("sam.parserStep");
/**
 * Identifies a pattern check so `issue` can replace its error.
 *
 * @category pipeline
 */
export const patternStep = Symbol("sam.patternStep");

/**
 * A step that validates unknown input, produced by `schema`.
 *
 * @category pipeline
 */
export type ParserStep<TInput, TOutput> = Step<TInput, TOutput> & {
    readonly [parserStep]: true;
};

type Mutable<T> = {-readonly [K in keyof T]: T[K]};

/**
 * The input narrowed to the members a pattern can match.
 *
 * @category pipeline
 */
export type NarrowByPattern<TInput, TPattern> = TInput extends unknown
    ? TPattern extends Partial<TInput>
        ? Exclude<keyof TPattern, keyof TInput> extends never
            ? TInput & Mutable<TPattern>
            : never
        : never
    : never;

/**
 * Rejects a pattern that could never match the input.
 *
 * @category pipeline
 */
export type CompatiblePattern<TInput, TPattern> = [NarrowByPattern<TInput, TPattern>] extends [never] ? never : unknown;

/**
 * A step that uses an object pattern to narrow the input type.
 *
 * @category pipeline
 */
export type PatternStep<TPattern extends object> = {
    <TInput>(input: TInput & CompatiblePattern<TInput, TPattern>): NarrowByPattern<TInput, TPattern>;
    readonly [patternStep]: TPattern;
};

/**
 * A step that is not a pattern refinement.
 *
 * @category pipeline
 */
export type RegularStep<TInput, TOutput, TContext = void> = Step<TInput, TOutput, TContext> & {
    readonly [patternStep]?: never;
};

/**
 * A sequence of steps.
 * Use `pipe` to add a step.
 * Use `run` to start the sequence.
 *
 * @category pipeline
 */
export interface Pipeline<TInput, TOutput, TContext = void> {
    pipe<TNext>(
        step: RegularStep<Awaited<TOutput>, TNext, TContext>,
    ): Pipeline<TInput, PipeResult<TOutput, TNext>, TContext>;
    pipe<const TPattern extends object>(
        step: PatternStep<TPattern> & CompatiblePattern<Awaited<TOutput>, TPattern>,
    ): Pipeline<TInput, PipeResult<TOutput, NarrowByPattern<Awaited<TOutput>, TPattern>>, TContext>;
    run(value: TInput): TOutput;
}

/**
 * A pipeline with a schema for the first step.
 * Its `parse` method accepts unknown input.
 *
 * @category pipeline
 */
export interface ParsedPipeline<TInput, TOutput, TContext = void> extends Pipeline<TInput, TOutput, TContext> {
    pipe<TNext>(
        step: RegularStep<Awaited<TOutput>, TNext, TContext>,
    ): ParsedPipeline<TInput, PipeResult<TOutput, TNext>, TContext>;
    pipe<const TPattern extends object>(
        step: PatternStep<TPattern> & CompatiblePattern<Awaited<TOutput>, TPattern>,
    ): ParsedPipeline<TInput, PipeResult<TOutput, NarrowByPattern<Awaited<TOutput>, TPattern>>, TContext>;
    parse(value: unknown): TOutput;
}

/**
 * A fixed context value or a factory that supplies a context for each run.
 *
 * @category pipeline
 */
export type ContextSource<TContext> = Fnify<TContext>;

/**
 * Creates pipelines with a common context type.
 * The calls `withContext(step)` and `withContext.pipe(step)` are equivalent.
 * If the context is asynchronous, the pipeline returns a promise.
 * Each step receives the resolved context.
 *
 * @category pipeline
 */
export type ContextualPipeline<TContext> = {
    <TInput, TOutput>(
        step: ParserStep<TInput, TOutput>,
    ): ParsedPipeline<TInput, PipeResult<TContext, TOutput>, Awaited<TContext>>;
    <TInput>(): Pipeline<TInput, PipeResult<TContext, TInput>, Awaited<TContext>>;
    <TInput, TOutput>(
        step: Step<TInput, TOutput, Awaited<TContext>>,
    ): Pipeline<TInput, PipeResult<TContext, TOutput>, Awaited<TContext>>;

    /** An alias for the context factory. The calls `pipe(step)` and `withContext(step)` are equivalent. */
    readonly pipe: ContextualPipeline<TContext>;
};

/**
 * A proposed move from one state value to another.
 *
 * @category state
 */
export type StateChange<TState> = {
    readonly from: TState;
    readonly to: TState;
};

/**
 * A shallow pattern matching some members of a state union.
 *
 * @category state
 */
export type StatePattern<TState> = TState extends unknown ? Partial<TState> : never;

/**
 * The name and pattern of a state and the list of permitted destination states.
 *
 * @category state
 */
export type TransitionStateDefinition<TState, TKey extends string = string> = {
    readonly name: string;
    readonly description?: string;
    readonly when: StatePattern<TState>;
    readonly to: readonly TKey[];
};

/**
 * The whole state graph, keyed by stable state identifiers.
 *
 * @category state
 */
export type TransitionDefinition<TState, TKey extends string = string> = Record<
    TKey,
    TransitionStateDefinition<TState, TKey>
>;

/**
 * The state identifiers of a definition.
 *
 * @category state
 */
export type TransitionKey<TDefinition> = Extract<keyof TDefinition, string>;

type PatternOf<TDefinition, TKey extends keyof TDefinition> = TDefinition[TKey] extends {readonly when: infer TPattern}
    ? Mutable<TPattern>
    : never;

/**
 * The state type narrowed to one named state.
 *
 * @category state
 */
export type TransitionState<TState, TDefinition, TKey extends TransitionKey<TDefinition>> = NarrowByPattern<
    TState,
    PatternOf<TDefinition, TKey>
>;

/**
 * Rejects a definition whose pattern could never match the state type.
 *
 * @category state
 */
export type ValidateTransitionDefinition<TState, TDefinition> = {
    [TKey in keyof TDefinition]: TDefinition[TKey] extends {readonly when: infer TPattern}
        ? [CompatiblePattern<TState, TPattern>] extends [never]
            ? never
            : TDefinition[TKey]
        : never;
};

type TransitionTargets<TDefinition, TKey extends TransitionKey<TDefinition>> = TDefinition[TKey] extends {
    readonly to: readonly (infer TTarget)[];
}
    ? Extract<TTarget, TransitionKey<TDefinition>>
    : never;

/**
 * The union of every `{from, to}` pair the graph permits.
 *
 * @category state
 */
export type AllowedStateChange<TState, TDefinition> = {
    [TFrom in TransitionKey<TDefinition>]: TransitionTargets<TDefinition, TFrom> extends infer TTo
        ? TTo extends TransitionKey<TDefinition>
            ? {
                  readonly from: TransitionState<TState, TDefinition, TFrom>;
                  readonly to: TransitionState<TState, TDefinition, TTo>;
              }
            : never
        : never;
}[TransitionKey<TDefinition>];

/**
 * The result type of a step wrapped by `issue`, with a thenable normalized to a native promise.
 *
 * @category pipeline
 * @see issue
 */
export type IssueResult<TOutput> = TOutput extends PromiseLike<infer TValue> ? Promise<Awaited<TValue>> : TOutput;

/**
 * The state type of a `Transitions` graph.
 *
 * @category state
 */
export type MapState<TMap> = TMap extends Transitions<infer TState, any> ? TState : never;

/**
 * The state definitions of a `Transitions` graph.
 *
 * @category state
 */
export type MapDefinition<TMap> = TMap extends Transitions<any, infer TDefinition> ? TDefinition : never;

/**
 * The handlers for `match`, one for each state of a `Transitions` graph.
 *
 * The explicit parameters let TypeScript infer literal types for `TOutput` before it knows `TContext`. A
 * conditional `Step` type would delay this inference. A handler that does not need the context can declare
 * only the input.
 *
 * @category state
 * @see match
 */
export type MapMatchHandlers<TMap, TOutput, TContext = void> = {
    [TKey in Extract<keyof MapDefinition<TMap>, string>]: (
        state: TransitionState<MapState<TMap>, MapDefinition<TMap>, TKey>,
        context: TContext,
    ) => TOutput;
};
