import type {TTLValue} from "./ttl.mjs";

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

/**
 * An exception for a request without valid proof of identity.
 * If the identity is known but has no permission, use `ForbiddenException`.
 *
 * @category exception
 */
export class UnauthenticatedException extends ApplicationException {}

/**
 * An exception for an action that the caller has no permission to do.
 * If the identity of the caller is not known, use `UnauthenticatedException`.
 *
 * @category exception
 */
export class ForbiddenException extends ApplicationException {}

/**
 * An exception for an action that conflicts with the current state of a resource.
 * Examples are a duplicate name and a change based on an old version.
 *
 * @category exception
 */
export class ConflictException extends ApplicationException {}

/**
 * The permitted number of actions in a period.
 *
 * @category exception
 * @see RateLimitException
 */
export type RateLimit = {
    /** The largest permitted number of actions in one `window`. */
    readonly max: number;
    /** The length of the period, for example `1m`. */
    readonly window: TTLValue;
    /** The number of milliseconds until the next permitted action, if it is known. */
    readonly retryAfter?: number;
};

/**
 * An exception for a caller that exceeds the permitted number of actions.
 *
 * @category exception
 * @example new RateLimitException("Too many logins", {max: 5, window: "1m", retryAfter: 20_000})
 */
export class RateLimitException extends ApplicationException {
    /**
     * The limit that the caller exceeded.
     *
     * @category exception
     */
    public readonly limit: RateLimit;

    public constructor(message: string | undefined, limit: RateLimit, options?: ErrorOptions) {
        super(message, options);

        this.limit = limit;
    }
}

/**
 * An exception for a feature that is declared but not implemented.
 *
 * @category exception
 */
export class NotImplementedException extends ApplicationException {}

/**
 * An exception for an error or invalid response from an external service.
 * If the service did not respond in time, use `TimeoutException`.
 *
 * @category exception
 */
export class UpstreamException extends ApplicationException {}

/**
 * An exception for a temporary state in which the application cannot do the action.
 * Examples are maintenance and overload. The caller can try again later.
 *
 * @category exception
 */
export class UnavailableException extends ApplicationException {}

/**
 * An exception for an operation that did not finish in time.
 * `AbortSignal.timeout` does not throw this exception. It uses the native `TimeoutError`.
 *
 * @category exception
 */
export class TimeoutException extends ApplicationException {}
