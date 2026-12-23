import type {Fnify} from "@typesec/the/type";

import type {ParsedPipeline, Pipeline} from "./class/Pipeline.mjs";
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
 * A schema step that narrows the current value.
 * The input type of the schema must be a subtype of the current type. For example, a schema for `{id: string}` can
 * follow a `Record<string, string>`, but a schema for a string cannot follow a number.
 * Only steps from `schema`, also inside `issue`, can narrow the value.
 *
 * @category pipeline
 * @see schema
 */
export type NarrowingStep<TCurrent, TInput, TOutput> = ParserStep<TInput, TOutput> &
    ([TInput] extends [TCurrent] ? unknown : never);

/**
 * The type of `run` and `parse` while the last step does not return the declared output.
 * It has no call signature, so a call is a type error that names both types.
 *
 * @category pipeline
 * @see DeclaredPipeline
 */
export type OutputMismatch<TCurrent, TAccepted> = {
    readonly current: TCurrent;
    readonly expected: TAccepted;
};

/**
 * The type of `run` and `parse` in a pipeline with a declared output.
 * It is a function only if the last step returns an accepted value.
 *
 * @category pipeline
 * @see DeclaredPipeline
 */
export type DeclaredRun<TValue, TOutput, TCurrent, TAccepted> = [Awaited<TCurrent>] extends [TAccepted]
    ? (value: TValue) => PipeResult<TCurrent, TOutput>
    : OutputMismatch<Awaited<TCurrent>, TAccepted>;

/**
 * A pipeline with an output type declared before its steps.
 * Each step receives the result of the previous step, and intermediate results can have any type.
 * You can call `run` only when the last step returns a value that the output accepts.
 *
 * `TCurrent` is the result of the last step.
 * `TAccepted` is the type that the output schema accepts. Without a schema, it is the same as `TOutput`.
 *
 * @category pipeline
 */
export interface DeclaredPipeline<TInput, TOutput, TContext = void, TCurrent = TInput, TAccepted = TOutput> {
    pipe<TNext>(
        step: RegularStep<Awaited<TCurrent>, TNext, TContext>,
    ): DeclaredPipeline<TInput, TOutput, TContext, PipeResult<TCurrent, TNext>, TAccepted>;
    pipe<const TPattern extends object>(
        step: PatternStep<TPattern> & CompatiblePattern<Awaited<TCurrent>, TPattern>,
    ): DeclaredPipeline<
        TInput,
        TOutput,
        TContext,
        PipeResult<TCurrent, NarrowByPattern<Awaited<TCurrent>, TPattern>>,
        TAccepted
    >;
    pipe<TStepInput, TNext>(
        step: NarrowingStep<Awaited<TCurrent>, TStepInput, TNext>,
    ): DeclaredPipeline<TInput, TOutput, TContext, PipeResult<TCurrent, TNext>, TAccepted>;
    readonly run: DeclaredRun<TInput, TOutput, TCurrent, TAccepted>;

    /**
     * Checks that a value is this pipeline or was created from it with `pipe`.
     * After the check, `run` accepts `TInput` and returns `TOutput` or a promise of it.
     * Only an output schema makes sure that the last step returns the declared output.
     */
    isOriginOf(value: unknown): value is DeclaredPipeline<TInput, TOutput, TContext, any, TAccepted>;
}

/**
 * A pipeline with a declared output and a schema for the first step.
 * Its `parse` method accepts unknown input under the same condition as `run`.
 *
 * @category pipeline
 */
export interface ParsedDeclaredPipeline<
    TInput,
    TOutput,
    TContext = void,
    TCurrent = TInput,
    TAccepted = TOutput,
> extends DeclaredPipeline<TInput, TOutput, TContext, TCurrent, TAccepted> {
    pipe<TNext>(
        step: RegularStep<Awaited<TCurrent>, TNext, TContext>,
    ): ParsedDeclaredPipeline<TInput, TOutput, TContext, PipeResult<TCurrent, TNext>, TAccepted>;
    pipe<const TPattern extends object>(
        step: PatternStep<TPattern> & CompatiblePattern<Awaited<TCurrent>, TPattern>,
    ): ParsedDeclaredPipeline<
        TInput,
        TOutput,
        TContext,
        PipeResult<TCurrent, NarrowByPattern<Awaited<TCurrent>, TPattern>>,
        TAccepted
    >;
    pipe<TStepInput, TNext>(
        step: NarrowingStep<Awaited<TCurrent>, TStepInput, TNext>,
    ): ParsedDeclaredPipeline<TInput, TOutput, TContext, PipeResult<TCurrent, TNext>, TAccepted>;
    readonly parse: DeclaredRun<unknown, TOutput, TCurrent, TAccepted>;
    isOriginOf(value: unknown): value is ParsedDeclaredPipeline<TInput, TOutput, TContext, any, TAccepted>;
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
    <TInput, TCurrent, TAccepted, TOutput>(
        step: ParserStep<TInput, TCurrent>,
        output: ParserStep<TAccepted, TOutput>,
    ): ParsedDeclaredPipeline<TInput, TOutput, Awaited<TContext>, PipeResult<TContext, TCurrent>, TAccepted>;
    <TInput, TCurrent, TAccepted, TOutput>(
        step: Step<TInput, TCurrent, Awaited<TContext>>,
        output: ParserStep<TAccepted, TOutput>,
    ): DeclaredPipeline<TInput, TOutput, Awaited<TContext>, PipeResult<TContext, TCurrent>, TAccepted>;
    <TInput, TOutput>(
        step: ParserStep<TInput, TOutput>,
    ): ParsedPipeline<TInput, PipeResult<TContext, TOutput>, Awaited<TContext>>;
    <TInput>(): Pipeline<TInput, PipeResult<TContext, TInput>, Awaited<TContext>>;
    <TInput, TOutput>(): DeclaredPipeline<TInput, TOutput, Awaited<TContext>, PipeResult<TContext, TInput>>;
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
