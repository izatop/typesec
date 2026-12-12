import type {Promisify} from "@typesec/the";
import {log} from "@typesec/tracer";

import {PendingError} from "./PendingError.mjs";
import type {PendingService} from "./PendingService.mjs";

/**
 * An error that `syncArray` throws when services are still pending.
 * A caller can wait for all these services before the next attempt.
 *
 * @category service
 */
export class PendingServiceList<T extends PendingService<any>> extends PendingError<T[]> {
    constructor(
        /**
         * The services that were pending at the time of the call to `syncArray`.
         *
         * @category service
         */
        readonly pendings: Promisify<T>[],
    ) {
        super();
    }

    /* oxlint-disable unicorn/no-thenable expected behavior */
    /**
     * Awaits every pending service in the list.
     *
     * @category service
     */
    public then<TResult1 = T[], TResult2 = never>(
        onfulfilled?: ((value: T[]) => TResult1 | PromiseLike<TResult1>) | null | undefined,
        onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null | undefined,
    ): PromiseLike<TResult1 | TResult2> {
        log("[PendingServiceList]: then(%d)", this.pendings.length);

        return Promise.all(this.pendings).then(onfulfilled, onrejected);
    }
}
