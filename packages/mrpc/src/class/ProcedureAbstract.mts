import z from "zod";

import type {ProcedureHandler} from "../interfaces.mjs";
import type {Contract} from "./Contract.mjs";

/**
 * Stores the contract and the handler for a procedure.
 * The `run` method returns the result in the current process.
 * The `encode` method also applies the output schema for transport.
 *
 * @category rpc
 */
export abstract class ProcedureAbstract<TContext, TIn extends z.ZodType, TOut extends z.ZodType, TRet, TRetEncoded> {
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

    /** Checks the input, runs the handler and encodes the result for transport. */
    public abstract encode(context: TContext, raw: unknown): TRetEncoded;

    /** Runs the handler over already-validated input. */
    public abstract run(context: TContext, input: z.output<TIn>): TRet;
}
