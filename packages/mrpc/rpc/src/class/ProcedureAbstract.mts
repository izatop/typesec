import type z from "zod";

import type {ProcedureHandler, Schema} from "../interfaces.mjs";
import type {Contract} from "./Contract.mjs";

/**
 * Stores the contract and the handler for a procedure.
 * The method `encode` applies the input and output schemas for a transport.
 * The method `run` calls the handler without them. To create a procedure, use `procedure`.
 *
 * @category rpc
 */
export abstract class ProcedureAbstract<TContext, TIn extends Schema, TOut extends Schema, TRet, TRetEncoded> {
    readonly #contract: Contract<TIn, TOut>;
    readonly #handler: ProcedureHandler<TContext, TIn, TRet>;

    constructor(contract: Contract<TIn, TOut>, handler: ProcedureHandler<TContext, TIn, TRet>) {
        this.#contract = contract;
        this.#handler = handler;
    }

    protected get contract() {
        return this.#contract;
    }

    protected get handler() {
        return this.#handler;
    }

    /**
     * Decodes the input, runs the handler and encodes the result for transport.
     *
     * @category rpc
     */
    public abstract encode(context: TContext, raw: unknown): TRetEncoded;

    /**
     * Runs the handler without validation of the input and the result.
     *
     * @category rpc
     */
    public abstract run(context: TContext, input: z.output<TIn>): TRet;
}
