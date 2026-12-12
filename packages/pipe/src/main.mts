import {async} from "@typesec/the/async";
import {fnify} from "@typesec/the/fn";
import type {Fn} from "@typesec/the/type";
import z from "zod";

import {ParsedPipeline, Pipeline} from "./class/Pipeline.mjs";
import {Transitions} from "./class/Transitions.mjs";
import {RefinementError} from "./errors.mjs";
import type {
    AllowedStateChange,
    ContextSource,
    ContextualPipeline,
    ParsedPipeline as ParsedPipelineContract,
    ParserStep,
    PatternStep,
    Pipeline as PipelineContract,
    StateChange,
    Step,
    TransitionDefinition,
    TransitionKey,
    TransitionState,
    ValidateTransitionDefinition,
} from "./interfaces.mjs";
import {parserStep, patternStep} from "./interfaces.mjs";

type IssueResult<TOutput> = TOutput extends PromiseLike<infer TValue> ? Promise<Awaited<TValue>> : TOutput;

type MapState<TMap> = TMap extends Transitions<infer TState, any> ? TState : never;
type MapDefinition<TMap> = TMap extends Transitions<any, infer TDefinition> ? TDefinition : never;
/**
 * The explicit parameters let TypeScript infer literal types for `TOutput` before it knows `TContext`. A
 * conditional `Step` type would delay this inference. A handler that does not need the context can declare
 * only the input.
 */
type MapMatchHandlers<TMap, TOutput, TContext = void> = {
    [TKey in Extract<keyof MapDefinition<TMap>, string>]: (
        state: TransitionState<MapState<TMap>, MapDefinition<TMap>, TKey>,
        context: TContext,
    ) => TOutput;
};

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
export function pipeline<TInput, TOutput>(step: Step<TInput, TOutput>): PipelineContract<TInput, TOutput>;
export function pipeline(step: Step<any, any> = (value) => value): PipelineContract<any, any> {
    return parserStep in step ? new ParsedPipeline(step) : new Pipeline(step);
}

/**
 * Supplies a context as the second argument of each pipeline step.
 * Use a fixed value for shared dependencies such as a service or a clock.
 * For a separate context per request, supply a factory.
 * The pipeline calls the factory once for each `run` or `parse`.
 *
 * Call the result directly or use its `pipe` method.
 * All steps in one run share the context.
 * This includes callbacks in `match`, `transform`, `refine` and `issue`.
 *
 * @category pipeline
 * @example const withStore = context(() => store.snapshot());
 * @example withStore(schema(Command)).pipe((command, store) => store.load(command.id))
 */
export function context<TContext>(source: ContextSource<TContext>): ContextualPipeline<TContext> {
    const factory = fnify(source) as Fn<[], unknown>;
    const create = (step: Fn<[input: any, context: any], any> = (value) => value) =>
        parserStep in step ? new ParsedPipeline(step, factory) : new Pipeline(step, factory);

    return Object.assign(create, {pipe: create}) as unknown as ContextualPipeline<TContext>;
}

/**
 * Changes a value and checks the result in one step.
 * The synchronous function that changes the value receives the context as its second argument.
 * The validator, `schema` or `trust`, receives only the result.
 * Put asynchronous work in a separate step.
 *
 * @category pipeline
 * @example transform(schema(NameSchema), (user) => user.name.trim())
 * @see trust
 */
export function transform<TInput, TNext, TOut, TContext = void>(
    validator: Step<TNext, TOut>,
    mutator: (input: TInput, context: TContext) => TNext,
): Step<TInput, TOut, TContext> {
    return Object.assign((input: TInput, context: TContext) => validator(mutator(input, context)), {
        [parserStep]: true as const,
    }) as unknown as Step<TInput, TOut, TContext>;
}

/**
 * Turns a Zod schema into a validating first stage.
 *
 * @category pipeline
 */
export function schema<TOutput, TInput = unknown>(schema: z.ZodType<TOutput, TInput>): ParserStep<TInput, TOutput> {
    return Object.assign((value: TInput) => schema.parse(value), {[parserStep]: true as const});
}

/**
 * Specifies the result type of a transformation without a runtime check.
 * Use this function only if you know that the result has the required type.
 *
 * @category pipeline
 * @example transform(trust<Label>(), (payment) => `#${payment.id}`)
 * @see transform
 */
export function trust<T>(): Step<T, T> {
    return (value) => value;
}

/**
 * Narrows the input type without changes to the value.
 * Use an object pattern, a type predicate or a state graph.
 * A predicate can receive the context as its second argument.
 *
 * With `Transitions` alone, the function checks a change from one state to another in `{from, to}`.
 * With a state key, it checks one value against that state.
 * A failed refinement throws `RefinementError`.
 *
 * @category pipeline
 * @example pipeline<Operation>().pipe(refine({kind: "avg"}))
 * @see RefinementError
 */
export function refine<
    TState extends object,
    TDefinition extends TransitionDefinition<TState, TransitionKey<TDefinition>>,
>(map: Transitions<TState, TDefinition>): Step<StateChange<TState>, AllowedStateChange<TState, TDefinition>>;
export function refine<
    TState extends object,
    TDefinition extends TransitionDefinition<TState, TransitionKey<TDefinition>>,
    TKey extends TransitionKey<TDefinition>,
>(map: Transitions<TState, TDefinition>, key: TKey): Step<TState, TransitionState<TState, TDefinition, TKey>>;
export function refine<TInput, TOutput extends TInput>(
    predicate: (input: TInput) => input is TOutput,
): Step<TInput, TOutput>;
export function refine<TInput, TOutput extends TInput, TContext>(
    predicate: (input: TInput, context: TContext) => input is TOutput,
): Step<TInput, TOutput, TContext>;
export function refine<const TPattern extends object>(pattern: TPattern): PatternStep<TPattern>;
export function refine(
    refinement: object | Fn<[input: any, context: any], boolean>,
    key?: string,
): Fn<[input: any, context: any], any> {
    if (refinement instanceof Transitions) {
        return key === undefined
            ? (change: StateChange<object>) => {
                  refinement.assert(change.from, change.to);
                  return change;
              }
            : (state: object) => {
                  const resolved = refinement.resolve(state);
                  if (resolved !== key) {
                      throw new RefinementError(`Expected state "${refinement.states[key]?.name ?? key}"`);
                  }

                  return state;
              };
    }

    if (typeof refinement === "function") {
        return (input, context) => {
            if (!refinement(input, context)) {
                throw new RefinementError("Value does not satisfy refinement");
            }

            return input;
        };
    }

    const pattern = refinement as Record<PropertyKey, unknown>;
    const keys = Reflect.ownKeys(pattern);
    if (keys.length === 0) {
        throw new RefinementError("Refinement pattern must not be empty");
    }

    return Object.assign(
        (input: Record<PropertyKey, unknown>) => {
            const matches =
                input !== null && input !== undefined && keys.every((key) => Object.is(input[key], pattern[key]));
            if (!matches) {
                throw new RefinementError("Value does not match refinement pattern");
            }

            return input;
        },
        {[patternStep]: refinement},
    ) as PatternStep<typeof refinement>;
}

/**
 * Creates a state machine from a schema and state definitions.
 * TypeScript infers the state type from the schema.
 * The machine identifies states and checks transitions without changes to the input.
 *
 * @category state
 * @example transitions(PaymentSchema, {created: {name: "Created", when: {status: "created"}, to: ["paid"]}})
 * @see match
 */
export function transitions<
    TSchema extends z.ZodType<object, any>,
    const TDefinition extends TransitionDefinition<z.output<TSchema>, TransitionKey<TDefinition>>,
>(
    _schema: TSchema,
    definition: TDefinition & ValidateTransitionDefinition<z.output<TSchema>, TDefinition>,
): Transitions<z.output<TSchema>, TDefinition> {
    return new Transitions<z.output<TSchema>, TDefinition>(definition);
}

/**
 * Selects the handler for the current state.
 * Supply a handler for each state.
 * Only the selected handler runs.
 * It receives the value for that state and the pipeline context.
 *
 * @category state
 * @example match(payments, {created: (payment, ctx) => ctx.provider.start(payment), paid: settle})
 * @see transitions
 */
export function match<const TMap extends Transitions<object, any>, const TOutput, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, TOutput, TContext>,
): Step<MapState<TMap>, TOutput, TContext>;
export function match<const TMap extends Transitions<object, any>, const TOutput, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, Promise<TOutput>, TContext>,
): Step<MapState<TMap>, Promise<TOutput>, TContext>;
export function match<const TMap extends Transitions<object, any>, const TSync, const TAsync, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, TSync | Promise<TAsync>, TContext>,
): Step<MapState<TMap>, TSync | Promise<TAsync>, TContext>;
export function match<const TMap extends Transitions<object, any>, const TSync, const TAsync, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, TSync | PromiseLike<TAsync>, TContext>,
): Step<MapState<TMap>, TSync | PromiseLike<TAsync>, TContext>;
export function match(
    map: Transitions<any, any>,
    handlers: Record<string, Fn<[state: any, context: any], any>>,
): Fn<[state: any, context: any], any> {
    return (state, context) => handlers[map.resolve(state)]!(state as never, context);
}

/**
 * Replaces the error from a step and keeps the input and output types.
 * The step and the error factory both receive the pipeline context.
 * The error message can include a request identifier from that context.
 *
 * If the step uses the context, specify the types of both parameters.
 * TypeScript checks `issue` before `pipe` can infer these types.
 *
 * @category pipeline
 * @example issue(schema(IdSchema), "Bad payment id")
 * @see context
 */
export function issue<TInput, TOutput>(
    step: ParserStep<TInput, TOutput>,
    error: string | ((reason: unknown, payload: unknown) => Error),
): ParserStep<TInput, IssueResult<TOutput>>;
export function issue<const TPattern extends object>(
    step: PatternStep<TPattern>,
    error: string | ((reason: unknown, payload: unknown) => Error),
): PatternStep<TPattern>;
export function issue<TInput, TOutput>(
    step: Step<TInput, TOutput>,
    error: string | ((reason: unknown, payload: TInput) => Error),
): Step<TInput, IssueResult<TOutput>>;
export function issue<TInput, TOutput, TContext>(
    step: (input: TInput, context: TContext) => TOutput,
    error: string | ((reason: unknown, payload: TInput, context: TContext) => Error),
): Step<TInput, IssueResult<TOutput>, TContext>;
export function issue(
    step: Fn<[input: any, context: any], any>,
    error: string | ((reason: unknown, payload: any, context: any) => Error),
): Fn<[input: any, context: any], any> {
    const mapError = (reason: unknown, payload: any, context: any): Error =>
        typeof error === "string" ? new Error(error, {cause: reason}) : error(reason, payload, context);

    const wrapped = (payload: any, context: any) => {
        try {
            const result = step(payload, context);

            return async.isThenable(result)
                ? Promise.resolve(result).catch((reason) => {
                      throw mapError(reason, payload, context);
                  })
                : result;
        } catch (reason) {
            throw mapError(reason, payload, context);
        }
    };

    if (parserStep in step) {
        Object.assign(wrapped, {[parserStep]: true as const});
    }
    if (patternStep in step) {
        Object.assign(wrapped, {[patternStep]: step[patternStep]});
    }

    return wrapped;
}
