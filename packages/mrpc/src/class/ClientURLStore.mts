/**
 * Stores the destination URL for `fetch`.
 * You can change the URL without a new client.
 *
 * @category rpc
 */
export class ClientURLStore {
    #url: string;

    constructor(url: string) {
        this.#url = url;
    }

    /**
     * The current endpoint.
     *
     * @category rpc
     */
    public get(): string {
        return this.#url;
    }
}
