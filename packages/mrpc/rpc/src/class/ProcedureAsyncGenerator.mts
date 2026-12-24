import type z from "zod";

import type {Schema} from "../interfaces.mjs";
import {decode, encode} from "../schema.mjs";
import type {ZodSubscription} from "../subscription.mjs";
import {ProcedureAbstract} from "./ProcedureAbstract.mjs";

/**
 * Stores a subscription procedure whose handler is an async generator.
 *
 * @category rpc
 */
export class ProcedureAsyncGenerator<
    TContext,
    TIn extends Schema,
    TOut extends Schema,
    ZSub extends ZodSubscription<TOut>,
> extends ProcedureAbstract<TContext, TIn, ZSub, z.output<ZSub>, unknown> {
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
            input: decode(input, raw),
        });

        return encode(output, result);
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
