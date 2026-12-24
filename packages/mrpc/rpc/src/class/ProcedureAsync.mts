import type z from "zod";

import type {Schema} from "../interfaces.mjs";
import {decode, encode} from "../schema.mjs";
import {ProcedureAbstract} from "./ProcedureAbstract.mjs";

/**
 * Stores a procedure whose handler is an async function.
 *
 * @category rpc
 */
export class ProcedureAsync<TContext, TIn extends Schema, TOut extends Schema> extends ProcedureAbstract<
    TContext,
    TIn,
    TOut,
    Promise<z.output<TOut>>,
    unknown
> {
    /**
     * Decodes the input, waits for the handler and encodes the result.
     *
     * @category rpc
     */
    public async encode(context: TContext, raw: unknown): Promise<z.input<TOut>> {
        const {
            config: {input, output},
        } = this.contract;

        const result = await this.handler({
            context,
            input: decode(input, raw),
        });

        return encode(output, result);
    }

    /**
     * Waits for the handler without validation of the input and the result.
     *
     * @category rpc
     */
    public async run(context: TContext, input: z.output<TIn>): Promise<z.output<TOut>> {
        return await this.handler({context, input});
    }
}
