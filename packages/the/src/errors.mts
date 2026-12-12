/**
 * The base class for application and framework errors on the client and server.
 * The transport uses its default error response for subclasses without a specific mapping.
 *
 * @category exception
 */
export class ApplicationException extends Error {
    /** Creates an exception with the native message and cause options. */
    public constructor(message?: string, options?: ErrorOptions) {
        super(message, options);

        this.name = new.target.name;
    }
}

/**
 * An exception for input that fails application validation.
 *
 * @category exception
 */
export class ValidationException extends ApplicationException {}

/**
 * An exception for a requested resource that does not exist.
 * The exception does not specify an HTTP or RPC status.
 * For a required configuration value that is absent, use an application error.
 *
 * @category exception
 */
export class NotFoundException extends ApplicationException {}

/**
 * An exception for a failed internal check.
 *
 * @category exception
 */
export class AssertionException extends ApplicationException {
    /**
     * Stable error code `ERR_ASSERTION` for identifying assertion failures.
     *
     * @category exception
     */
    public readonly code = "ERR_ASSERTION";
}
