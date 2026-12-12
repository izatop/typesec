/**
 * The base class for protocol instances.
 * Each instance contains one request.
 * Subclasses provide access to the request through the same interface for HTTP and CLI handlers.
 *
 * @category protocol
 */
export abstract class ProtoAbstract<TIn> {
    readonly #input: TIn;

    constructor(input: TIn) {
        this.#input = input;
    }

    /**
     * The input request for this protocol instance.
     *
     * @category protocol
     */
    public get input(): TIn {
        return this.#input;
    }
}
