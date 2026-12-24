import z from "zod";

import type {ZodSubscription} from "../subscription.mjs";
import {ProcedureAbstract} from "./ProcedureAbstract.mjs";

/**
 * Stores a subscription procedure whose handler is an async generator.
 *
 * @category rpc
 */
export class ProcedureAsyncGenerator<
    TContext,
    TIn extends z.ZodType,
    TOut extends z.ZodType,
    ZSub extends ZodSubscription<TOut>,
> extends ProcedureAbstract<TContext, TIn, ZSub, z.output<ZSub>, z.input<ZSub>> {
    /**
     * Decodes the input and returns a stream that encodes each value on demand.
     *
     * @category rpc
     */
    public encode(context: TContext, raw: unknown): z.input<ZSub> {
        const {
            config: {input, output},
        } = this.contract;

        const result = this.handler({
            context,
            input: input.parse(raw),
        });

        return output.encode(result);
    }

    /**
     * Returns the generator of the handler without validation of the input and the values.
     *
     * @category rpc
     */
    public run(context: TContext, input: z.output<TIn>) {
        return this.handler({context, input});
    }
}
