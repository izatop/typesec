import type {Fn} from "@typesec/the/type";

import {Transitions} from "./class/Transitions.mjs";
import {RefinementError} from "./errors.mjs";
import type {
    AllowedStateChange,
    PatternStep,
    StateChange,
    Step,
    TransitionDefinition,
    TransitionKey,
    TransitionState,
} from "./interfaces.mjs";
import {patternStep} from "./interfaces.mjs";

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
