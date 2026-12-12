import type {BunRequest} from "bun";

const cache = new WeakMap<Request, ReuseRequest>();

/**
 * Stores the request body as text on the first read.
 * Other transforms can read the same body again.
 *
 * @category http
 */
export class ReuseRequest {
    #text: Promise<string> | null = null;

    readonly #request: BunRequest;

    constructor(request: BunRequest) {
        this.#request = request;
    }

    /**
     * Returns the same wrapper for each call with the same request.
     *
     * @category http
     */
    public static factory(req: BunRequest): ReuseRequest {
        return cache.getOrInsertComputed(req, () => new this(req));
    }

    /**
     * The wrapped request.
     *
     * @category http
     */
    public get request(): BunRequest {
        return this.#request;
    }

    /**
     * Request headers.
     *
     * @category http
     */
    public get headers(): Headers {
        return this.#request.headers;
    }

    /**
     * Request URL.
     *
     * @category http
     */
    public get url(): string {
        return this.#request.url;
    }

    /**
     * Request method.
     *
     * @category http
     */
    public get method(): string {
        return this.#request.method;
    }

    /**
     * Reads the request body once and stores the text for subsequent calls.
     *
     * @category http
     */
    public text(): Promise<string> {
        return this.#text === null ? this.#reuseText() : this.#text;
    }

    /**
     * Parses the stored text as JSON.
     *
     * @category http
     */
    public json(): Promise<unknown> {
        return this.text().then((res) => JSON.parse(res));
    }

    #reuseText(): Promise<string> {
        return (this.#text = this.#request.text());
    }
}
