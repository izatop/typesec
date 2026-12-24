import {async} from "@typesec/the/async";
import z from "zod";

import {ProcedureAbstract} from "./ProcedureAbstract.mjs";

/**
 * Stores a procedure whose handler is not an async function.
 *
 * @category rpc
 */
export class ProcedureSync<TContext, TIn extends z.ZodType, TOut extends z.ZodType> extends ProcedureAbstract<
    TContext,
    TIn,
    TOut,
    z.output<TOut>,
    z.input<TOut>
> {
    /**
     * Decodes the input, runs the handler and encodes the result.
     * If the handler returns a promise, the method returns a promise of the encoded result.
     *
     * @category rpc
     */
    public encode(context: TContext, raw: unknown): z.input<TOut> {
        const {
            config: {input, output},
        } = this.contract;

        const result: unknown = this.handler({
            context,
            input: input.parse(raw),
        });

        // The types of `procedure` also accept a function without `async` that returns a promise.
        if (async.isPromise(result)) {
            return result.then((value) => output.encode(value as z.output<TOut>)) as z.input<TOut>;
        }

        return output.encode(result as z.output<TOut>);
    }

    /**
     * Runs the handler without validation of the input and the result.
     *
     * @category rpc
     */
    public run(context: TContext, input: z.output<TIn>): z.output<TOut> {
        return this.handler({context, input});
    }
}
