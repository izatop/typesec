import z from "zod";

import {ProcedureAbstract} from "./ProcedureAbstract.mjs";

/**
 * Stores a procedure whose handler is an async function.
 *
 * @category rpc
 */
export class ProcedureAsync<TContext, TIn extends z.ZodType, TOut extends z.ZodType> extends ProcedureAbstract<
    TContext,
    TIn,
    TOut,
    Promise<z.output<TOut>>,
    Promise<z.input<TOut>>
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
            input: input.parse(raw),
        });

        return output.encode(result);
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
