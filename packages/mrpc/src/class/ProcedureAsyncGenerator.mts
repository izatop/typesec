import z from "zod";

import type {ZodSubscription} from "../subscription.mjs";
import {ProcedureAbstract} from "./ProcedureAbstract.mjs";

/**
 * A subscription procedure.
 * Its handler returns an asynchronous generator.
 *
 * @category rpc
 */
export class ProcedureAsyncGenerator<
    TContext,
    TIn extends z.ZodType,
    TOut extends z.ZodType,
    ZSub extends ZodSubscription<TOut>,
> extends ProcedureAbstract<
    TContext,
    TIn,
    ZSub,
    AsyncIteratorObject<z.input<TOut>>,
    AsyncIterableIterator<z.output<TOut>>
> {
    /**
     * Validates the input and returns a stream.
     * The stream validates each value before delivery.
     *
     * @category rpc
     */
    public encode(context: TContext, raw: unknown): AsyncIterableIterator<z.output<TOut>> {
        const {
            config: {input, output},
        } = this.contract;

        const result = this.handler({
            context,
            input: input.parse(raw),
        });

        return output.encode(result as z.output<ZSub>) as AsyncIterableIterator<z.output<TOut>>;
    }

    /**
     * Calls the handler with validated input and returns its generator.
     *
     * @category rpc
     */
    public run(context: TContext, input: z.output<TIn>) {
        return this.handler({context, input});
    }
}
