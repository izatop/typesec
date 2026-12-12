import {ApplicationException} from "@typesec/the";

/**
 * Limits the wait for asynchronous work.
 * Pending work continues after the deadline.
 *
 * @category runtime
 */
export class DeadlineTimeout {
    readonly #timeout: number;

    /** Sets the timeout in milliseconds for each call to race or allSettled. */
    constructor(timeout: number) {
        this.#timeout = timeout;
    }

    /**
     * Returns the result of the input promise or passes its rejection to the caller.
     * If the deadline expires first, the method rejects with `reason`.
     * The method clears the timer after the race ends.
     *
     * @category runtime
     * @example await new DeadlineTimeout(5000).race(release())
     */
    public async race<T>(
        pending: Promise<T>,
        reason: ApplicationException = new ApplicationException("Deadline timeout exceeded"),
    ): Promise<T> {
        const deadline = Promise.withResolvers<never>();
        const id = setTimeout(() => deadline.reject(reason), this.#timeout);

        try {
            return await Promise.race([pending, deadline.promise]);
        } finally {
            clearTimeout(id);
        }
    }

    /**
     * Returns each result or rejection in input order.
     * If any promise is pending at the deadline, the method rejects the batch with `reason`.
     *
     * @category runtime
     * @example await new DeadlineTimeout(5000).allSettled([closeServer(), closeDatabase()])
     */
    public allSettled<T>(
        pending: Promise<T>[],
        reason: ApplicationException = new ApplicationException("Timeout exceeded"),
    ): Promise<PromiseSettledResult<T>[]> {
        return this.race(Promise.allSettled(pending), reason);
    }
}
