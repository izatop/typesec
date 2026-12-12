import type z from "zod";

import type {ContractDomain} from "../interfaces.mjs";

/**
 * Defines the input and output schemas for a procedure.
 * The backend uses the schemas for validation.
 * The client uses them to encode requests and decode responses.
 *
 * @category rpc
 */
export class Contract<TIn extends z.ZodType, TOut extends z.ZodType> {
    #input: TIn;
    #output: TOut;

    constructor(input: TIn, output: TOut) {
        this.#input = input;
        this.#output = output;
    }

    /**
     * The input and output schemas.
     *
     * @category rpc
     */
    public get config(): ContractDomain<TIn, TOut> {
        return {input: this.#input, output: this.#output};
    }

    /**
     * A contract with a different input schema.
     *
     * @category rpc
     */
    public input<TNextInput extends z.ZodType>(input: TNextInput): Contract<TNextInput, TOut> {
        return new Contract(input, this.#output);
    }

    /**
     * A contract with a different output schema.
     *
     * @category rpc
     */
    public output<TNextOutput extends z.ZodType>(output: TNextOutput): Contract<TIn, TNextOutput> {
        return new Contract(this.#input, output);
    }
}
