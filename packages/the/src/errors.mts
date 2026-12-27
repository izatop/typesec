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

/**
 * An exception for work that stops because the process received an exit signal.
 * As a subclass of `UnavailableException`, it tells the caller to try again later.
 *
 * @category exception
 * @example controller.abort(new ShutdownException("SIGTERM"))
 */
export class ShutdownException extends UnavailableException {
    /**
     * The name of the exit signal, for example `SIGTERM`.
     *
     * @category exception
     */
    public readonly signal: string;

    public constructor(signal: string, options?: ErrorOptions) {
        super(`Runtime shutdown requested by ${signal}`, options);

        this.signal = signal;
    }
}

/**
 * An exception for work that was cancelled before it finished.
 * If a process exit signal caused the cancellation, use `ShutdownException`.
 *
 * @category exception
 */
export class AbortException extends ApplicationException {}

/**
 * Checks if the error or one of its nested causes is the given reason.
 * The function compares by identity and does not search `AggregateError.errors` or `SuppressedError.suppressed`.
 *
 * @category exception
 * @example
 * const reason = new AbortException("Cancelled")
 * isCausedBy(new Error("Import failed", {cause: reason}), reason) // true
 */
export function isCausedBy(error: unknown, reason: unknown): boolean {
    const seen = new Set<unknown>();

    for (let cause = error; !seen.has(cause); cause = cause.cause) {
        if (cause === reason) {
            return true;
        }

        if (!(cause instanceof Error)) {
            return false;
        }

        seen.add(cause);
    }

    return false;
}
