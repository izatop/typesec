import {ApplicationException} from "@typesec/the";

/**
 * Limits how long a caller waits for asynchronous work. Pending work continues after the deadline.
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
     * Forwards the input promise's value or rejection. If the timeout expires first, rejects with `reason`.
     * Awaiting the race inside `try` ensures that `finally` clears the timer only after the race settles.
     * If the input settles first, the pending deadline promise can then be garbage-collected.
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
     * Returns settlement results in input order, including individual rejections.
     * If the shared deadline expires while any input is pending, rejects the batch with `reason`.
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
