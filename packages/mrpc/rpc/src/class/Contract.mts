import type z from "zod";

import type {ContractDomain} from "../interfaces.mjs";

/**
 * Stores the input and output schemas of a procedure.
 * The backend decodes inputs and encodes results with them. The client does the opposite.
 * To create a contract, use `contract`.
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
     * Returns the input and output schemas.
     *
     * @category rpc
     */
    public get config(): ContractDomain<TIn, TOut> {
        return {input: this.#input, output: this.#output};
    }

    /**
     * Creates a contract with a different input schema and the same output schema.
     *
     * @category rpc
     */
    public input<TNextInput extends z.ZodType>(input: TNextInput): Contract<TNextInput, TOut> {
        return new Contract(input, this.#output);
    }

    /**
     * Creates a contract with a different output schema and the same input schema.
     *
     * @category rpc
     */
    public output<TNextOutput extends z.ZodType>(output: TNextOutput): Contract<TIn, TNextOutput> {
        return new Contract(this.#input, output);
    }
}
