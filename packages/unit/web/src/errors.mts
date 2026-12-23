import {RateLimitException} from "@typesec/the";

import type {ErrorStatuses} from "./schema.mts";

/**
 * The HTTP status codes of the errors that `WebUnit` knows.
 *
 * @category routing
 * @see toStatus
 */
export const DEFAULT_STATUSES: ErrorStatuses = {
    /**
     * Input that fails application validation.
     *
     * @category routing
     */
    ValidationException: 400,
    /**
     * Input that fails a schema in a step.
     *
     * @category routing
     */
    ZodError: 400,
    /**
     * A resource that does not exist.
     *
     * @category routing
     */
    NotFoundException: 404,
    /**
     * A caller that did not prove its identity.
     *
     * @category routing
     */
    UnauthenticatedException: 401,
    /**
     * A caller without permission for the action.
     *
     * @category routing
     */
    ForbiddenException: 403,
    /**
     * An action that conflicts with the state of a resource.
     *
     * @category routing
     */
    ConflictException: 409,
    /**
     * A caller that exceeds the permitted number of actions.
     *
     * @category routing
     */
    RateLimitException: 429,
    /**
     * A feature that is not implemented.
     *
     * @category routing
     */
    NotImplementedException: 501,
    /**
     * An error from an external service.
     *
     * @category routing
     */
    UpstreamException: 502,
    /**
     * A temporary state in which the application cannot do the action.
     *
     * @category routing
     */
    UnavailableException: 503,
    /**
     * An operation that did not finish in time.
     *
     * @category routing
     */
    TimeoutException: 504,
};

/**
 * Finds the HTTP status code for an error by the name of its class.
 * If the map does not contain the class, the function checks its base classes. An unknown error has the code 500.
 *
 * @category routing
 * @example
 * class UserNotFoundException extends NotFoundException {}
 * toStatus(new UserNotFoundException(), {NotFoundException: 404}) // 404
 */
export function toStatus(cause: unknown, statuses: ErrorStatuses): number {
    if (!(cause instanceof Error)) {
        return 500;
    }

    const names = [cause.name];

    for (let proto = Object.getPrototypeOf(cause); proto; proto = Object.getPrototypeOf(proto)) {
        names.push(proto.constructor.name);
    }

    const known = names.find((name) => Object.hasOwn(statuses, name));

    return (known !== undefined && statuses[known]) || 500;
}

/**
 * Creates the response headers for an error.
 * For a `RateLimitException` with `retryAfter`, the header `Retry-After` contains whole seconds, rounded up.
 *
 * @category routing
 */
export function toHeaders(cause: unknown): Record<string, string> {
    if (!(cause instanceof RateLimitException) || cause.limit.retryAfter === undefined) {
        return {};
    }

    return {"retry-after": `${Math.max(0, Math.ceil(cause.limit.retryAfter / 1000))}`};
}
