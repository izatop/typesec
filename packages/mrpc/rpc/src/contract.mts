import z from "zod";

import {Contract} from "./class/Contract.mjs";
import type {Schema} from "./interfaces.mjs";

/**
 * The input and output schemas for a contract.
 * Without an input schema, the contract accepts only `null`.
 * Without an output schema, the handler returns no value and the client receives `null`.
 *
 * @category rpc
 */
export type ContractArgs<TInput extends Schema, TOutput extends Schema> = {
    input?: TInput;
    output?: TOutput;
};

/**
 * Defines the input and output schemas of a procedure for the client and the backend.
 * Accepts Zod and Zod Mini schemas. For an omitted input, pass `[null]` in a query.
 * For an omitted output, return no value from the handler. The query result is `null`.
 * For a stream of values, use `subscription` as the output schema.
 *
 * @category rpc
 * @example contract({input: z.string(), output: z.number()})
 */
export function contract<TInput extends Schema, TOutput extends Schema>(
    args: Required<ContractArgs<TInput, TOutput>>,
): Contract<TInput, TOutput>;
export function contract<TInput extends Schema = z.ZodNull, TOutput extends Schema = z.ZodVoid>(
    args: ContractArgs<TInput, TOutput>,
): Contract<TInput, TOutput>;
export function contract(args: ContractArgs<Schema, Schema>): Contract<Schema, Schema> {
    return new Contract(args.input ?? z.null(), args.output ?? z.void());
}
