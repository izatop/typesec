/**
 * Supplies the URL to `ClientFetchProtocol` for each request.
 * To change the URL without a new client, override `get` in a subclass.
 *
 * @category rpc
 */
export class ClientURLStore {
    #url: string;

    constructor(url: string) {
        this.#url = url;
    }

    /**
     * Returns the URL for the next request.
     *
     * @category rpc
     */
    public get(): string {
        return this.#url;
    }
}
