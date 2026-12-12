import {identify, type Promisify} from "@typesec/the";
import {log} from "@typesec/tracer";

import type {Service} from "./interfaces.mjs";
import {PendingError} from "./PendingError.mjs";
import type {ServiceRef} from "./ServiceRef.mjs";

/**
 * An error that `sync` throws while a service factory is active.
 *
 * @category service
 */
export class PendingService<T extends Service> extends PendingError<T> {
    constructor(
        /**
         * The reference to the pending service.
         *
         * @category service
         */
        readonly ref: ServiceRef<T>,
        /**
         * The promise for the pending service.
         * You can also wait for the error itself.
         *
         * @category service
         */
        readonly pending: Promisify<T>,
    ) {
        super();
    }

    /* oxlint-disable unicorn/no-thenable expected behavior */
    /**
     * Waits for the service when the caller uses `await` on this error.
     *
     * @category service
     */
    public then<TResult1 = T, TResult2 = never>(
        onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null | undefined,
        onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null | undefined,
    ): PromiseLike<TResult1 | TResult2> {
        log("[PendingService]: then(%s)", identify(this.ref.ctor));

        return Promise.resolve(this.pending).then(onfulfilled, onrejected);
    }
}
