import type {KeyOf, Rec} from "@typesec/the/type";
import type z from "zod";

import type {Backend} from "./class/Backend.mjs";
import type {Contract} from "./class/Contract.mjs";
import type {ProcedureAbstract} from "./class/ProcedureAbstract.mjs";

/**
 * A lightweight constraint for Zod and Zod Mini schemas in MRPC contracts.
 * Use it to preserve the concrete type of a schema passed to a generic contract helper.
 * For direct calls to `z.parse` or `z.encode`, use a concrete schema or `z.core.$ZodType`.
 *
 * @category rpc
 * @example const read = <T extends Schema>(output: T) => contract({output});
 * @see contract
 */
export type Schema = z.core.SomeType;

/**
 * The input and output schemas that a contract stores.
 *
 * @category rpc
 */
export type ContractDomain<TIn extends Schema, TOut extends Schema> = {
    input: TIn;
    output: TOut;
};

/**
 * The argument of a procedure handler: the context and the decoded input.
 *
 * @category rpc
 */
export type ProcedureHandlerArgs<TContext, TIn> = {
    context: TContext;
    input: z.output<TIn>;
};

/**
 * The function that a procedure runs for each query.
 *
 * @category rpc
 */
export type ProcedureHandler<TContext, TIn extends Schema, TRet> = (input: ProcedureHandlerArgs<TContext, TIn>) => TRet;

/**
 * A named tree of contracts that the backend and the client share.
 * To create a domain, use `domain`.
 *
 * @category rpc
 */
export type Domain<N extends string, T extends Rec<string, unknown>> = {
    name: N;
    root: T;
};

/**
 * Types that extract parts of a domain.
 *
 * @category rpc
 */
export namespace Domain {
    /** The contract tree of a domain. */
    export type Infer<T extends Domain<any, any>> = T["root"];
}

/**
 * The procedures for a domain.
 * Each procedure corresponds to a contract at the same position in the tree.
 *
 * @category rpc
 */
export type Implementation<TContext, T extends Rec<string, unknown>> = {
    [K in keyof T & string]: T[K] extends Contract<any, any>
        ? ProcedureAbstract<TContext, T[K]["config"]["input"], T[K]["config"]["output"], any, any>
        : T[K] extends Rec<string, any>
          ? Implementation<TContext, T[K]>
          : never;
};

/**
 * A function that calls one procedure with a fixed context.
 *
 * @category rpc
 */
export type StaticHandler<TIn, TOut> = (input: TIn) => TOut;

/**
 * The tree of functions that `Backend.createStatic` returns.
 *
 * @category rpc
 */
export type StaticResolvers<T extends Rec<string, unknown>> = {
    [K in KeyOf<T, string>]: T[K] extends ProcedureAbstract<any, infer TIn, any, infer TOut, any>
        ? StaticHandler<z.output<TIn>, TOut>
        : T[K] extends Rec
          ? StaticResolvers<T[K]>
          : never;
};

/**
 * The type of a `backend` function with a fixed context type.
 *
 * @category rpc
 */
export type ContextualBackend<TContext> = {
    <TDomain extends Domain<any, any>, TImpl extends Implementation<TContext, Domain.Infer<TDomain>>>(
        domain: TDomain,
        impl: TImpl,
    ): Backend<TContext, TDomain, TImpl>;
};

/**
 * The encoded query that the transport sends.
 *
 * @category rpc
 */
export type ProtocolRequest = {
    query: unknown;
};

/**
 * One validation issue and the path of the invalid value.
 *
 * @category rpc
 */
export type ProtocolErrorIssue = {
    message: string;
    path?: string;
};

/**
 * The message and the validation issues of a failed query.
 *
 * @category rpc
 */
export type ProtocolErrorReason = {
    message: string;
    issues: ProtocolErrorIssue[];
};

/**
 * The response of a transport to a query: encoded data and a status code.
 * If `reason` is present, the query failed and `Client.query` throws a `ClientError`.
 *
 * @category rpc
 */
export type ProtocolResponse = {
    data: Rec | null;
    reason?: ProtocolErrorReason;
    code: number;
    debug?: unknown;
};

/**
 * Defines how the client sends queries and receives responses.
 * Implement this interface to use a transport other than `ClientFetchProtocol`.
 *
 * @category rpc
 */
export interface IClientProtocol {
    query(request: ProtocolRequest): Promise<ProtocolResponse>;
    /** Opens the encoded stream for a subscription ID from the query response. */
    subscribe?: (id: string) => AsyncIterable<unknown>;
}
