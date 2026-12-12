/**
 * An exception with an HTTP status code.
 * The protocol uses this code for the error response.
 *
 * @category http
 */
export class ServeError extends Error {
    /**
     * The HTTP status code for the response.
     *
     * @category http
     */
    public readonly code: number;

    constructor(message = "Internal Server Error", code = 500, options?: ErrorOptions) {
        super(message, options);
        this.code = code;
    }
}
