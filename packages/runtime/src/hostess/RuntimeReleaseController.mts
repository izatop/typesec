import {ApplicationException, assert} from "@typesec/the";
import {DeadlineTimeout} from "@typesec/the/async";

import {logger} from "../logger.mts";
import type {HostAbstract} from "./HostAbstract.mts";
import type {Hostess} from "./Hostess.mts";

/**
 * Releases queued runtime hosts in batches with a five-second timeout per batch.
 * If release fails or times out, the controller asks the current host to close with exit code 1.
 *
 * @category runtime
 */
export class RuntimeReleaseController {
    readonly #hostess: Hostess;

    readonly #queue: HostAbstract[] = [];

    readonly #releaseTimeout = 5_000;

    constructor(hostess: Hostess) {
        this.#hostess = hostess;
    }

    /**
     * Queues a host for release and restarts the one-millisecond timer for the batch.
     * Hosts queued during release go into a separate batch.
     *
     * @category runtime
     * @see Hostess.increment
     */
    public enqueue(host: HostAbstract): void {
        this.#hostess.fire("release.enqueue", host);
        this.#queue.push(host);

        const release = () => {
            this.#hostess.off("release.enqueue", listener);
            this.#release(this.#queue.splice(0));
        };

        const id = setTimeout(release, 1);
        const listener = () => void clearTimeout(id);
        this.#hostess.once("release.enqueue", listener);
    }

    #release = async (queue: readonly HostAbstract[]): Promise<void> => {
        this.#hostess.fire("release.release", queue.length);

        try {
            const ops: Promise<void>[] = [];
            const tc = new DeadlineTimeout(this.#releaseTimeout);
            for (const host of queue) {
                ops.push(host.release());
            }

            const errors: unknown[] = [];
            const allSettled = await tc.allSettled(ops);
            for (const row of allSettled) {
                if (row.status === "rejected") {
                    errors.push(row.reason);
                    logger.error(row.reason);
                }
            }

            this.#hostess.fire("release.done", errors);

            assert(
                errors.length === 0,
                new ApplicationException(`Failed to release ${errors.length} of ${allSettled.length} queued runtimes`, {
                    cause: errors[0],
                }),
            );

            logger.info("Released %d generations", allSettled.length);
        } catch (reason) {
            const host = this.#hostess.runtime.getHost();

            return host.close(1, reason);
        } finally {
            queue.forEach((host) => host.dispose());
        }
    };
}
