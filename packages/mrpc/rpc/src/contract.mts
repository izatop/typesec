import z from "zod";

import {Contract} from "./class/Contract.mjs";

/**
 * The input and output schemas for a contract.
 * Without an input schema, the contract accepts only `null`.
 * Without an output schema, the handler returns no value and the client receives `null`.
 *
 * @category rpc
 */
export type ContractArgs<TInput extends z.ZodType, TOutput extends z.ZodType> = {
    input?: TInput;
    output?: TOutput;
};

/**
 * Defines the input and output schemas of a procedure for the client and the backend.
 * For a stream of values, use `subscription` as the output schema.
 *
 * @category rpc
 * @example contract({input: z.string(), output: z.number()})
 */
export function contract<TInput extends z.ZodType = z.ZodNull, TOutput extends z.ZodType = z.ZodVoid>(
    args: ContractArgs<TInput, TOutput>,
): Contract<TInput, TOutput> {
    return new Contract(args.input ?? z.null(), args.output ?? z.void()) as Contract<TInput, TOutput>;
}
