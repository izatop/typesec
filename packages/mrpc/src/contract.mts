import z from "zod";

import {Contract} from "./class/Contract.mjs";

/**
 * The input and output schemas for a contract.
 * Without an input schema, the contract accepts no argument.
 * Without an output schema, it returns no value.
 *
 * @category rpc
 */
export type ContractArgs<TInput extends z.ZodType, TOutput extends z.ZodType> = {
    input?: TInput;
    output?: TOutput;
};

/**
 * Defines the procedure signature that the client and backend share.
 *
 * @category rpc
 * @example contract({input: z.string(), output: z.number()})
 */
export function contract<TInput extends z.ZodType, TOutput extends z.ZodType>(
    args: ContractArgs<TInput, TOutput>,
): Contract<TInput, TOutput> {
    return new Contract(args.input ?? z.never(), args.output ?? z.void()) as Contract<TInput, TOutput>;
}
