import type {KeyOf, Rec} from "@typesec/the/type";
import z from "zod";

import type {Backend} from "./class/Backend.mjs";
import type {Contract} from "./class/Contract.mjs";
import type {ProcedureAbstract} from "./class/ProcedureAbstract.mjs";

/**
 * The input and output schemas a contract holds.
 *
 * @category rpc
 */
export type ContractDomain<TIn extends z.ZodType, TOut extends z.ZodType> = {
    input: TIn;
    output: TOut;
};

/**
 * The caller context and the validated input for a procedure handler.
 *
 * @category rpc
 */
export type ProcedureHandlerArgs<TContext, TIn> = {
    context: TContext;
    input: z.output<TIn>;
};

/**
 * The body of one procedure.
 *
 * @category rpc
 */
export type ProcedureHandler<TContext, TIn extends z.ZodType, TRet> = (
    input: ProcedureHandlerArgs<TContext, TIn>,
) => TRet;

/**
 * A named tree of contracts, shared by the backend and the client.
 *
 * @category rpc
 */
export type Domain<N extends string, T extends Rec<string, unknown>> = {
    name: N;
    root: T;
};

/**
 * Type helpers over a domain.
 *
 * @category rpc
 */
export namespace Domain {
    /** The contract tree of a domain. */
    export type Infer<T extends Domain<any, any>> = T extends Domain<any, infer R> ? R : never;
}

/**
 * The procedures for a domain.
 * Each procedure corresponds to a contract at the same position in the tree.
 *
 * @category rpc
 */
export type Implementation<TContext, T extends Rec<string, unknown>> = {
    [K in KeyOf<T, string>]: T[K] extends Contract<infer TIn, infer TOut>
        ? ProcedureAbstract<TContext, TIn, TOut, any, any>
        : T[K] extends Rec<string, any>
          ? Implementation<TContext, T[K]>
          : never;
};

/**
 * A procedure bound to a context, callable as a plain function.
 *
 * @category rpc
 */
export type StaticHandler<TIn, TOut> = (input: TIn) => TOut;

/**
 * A set of procedures with a shared context.
 * You can call the procedures directly in the same process.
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
 * Builds backends that all share one context type.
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
 * One validation issue, with the path it applies to.
 *
 * @category rpc
 */
export type ProtocolErrorIssue = {
    message: string;
    path?: string;
};

/**
 * The error message and the issues that caused the failure.
 *
 * @category rpc
 */
export type ProtocolErrorReason = {
    message: string;
    issues: ProtocolErrorIssue[];
};

/**
 * The encoded data and status code from the transport.
 * If the call fails, the response includes the reason.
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
 * Implement this interface to use a different transport.
 *
 * @category rpc
 */
export interface IClientProtocol {
    query(request: ProtocolRequest): Promise<ProtocolResponse>;
    /** Opens the encoded stream for a subscription ID from the query response. */
    subscribe?: (id: string) => AsyncIterable<unknown>;
}
