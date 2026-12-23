import type {Step} from "./interfaces.mjs";
import {parserStep} from "./interfaces.mjs";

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
