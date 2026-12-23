import {async} from "@typesec/the/async";
import type {Fn} from "@typesec/the/type";

import type {IssueResult, ParserStep, PatternStep, Step} from "./interfaces.mjs";
import {parserStep, patternStep} from "./interfaces.mjs";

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
