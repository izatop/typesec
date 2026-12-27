import {assert, AssertionException, type TaskResult} from "@typesec/the";
import {type RunningContext} from "@typesec/unit";

import type {LoadedRoute} from "../routes.mts";
import type {WebEnv} from "../schema.mts";
import {WebUnit} from "../WebUnit.mts";

export class WebTestUnit extends WebUnit {
    #server?: Bun.Server<unknown>;
    #started = Promise.withResolvers<void>();

    /** Resolves when the server of the last `run` starts and rejects if that `run` fails first. */
    public get started(): Promise<void> {
        return this.#started.promise;
    }

    public get url(): string {
        return this.ensureServer().url.toString();
    }

    public ensureServer(): Bun.Server<unknown> {
        assert(this.#server, new AssertionException("No server initialized"));

        return this.#server;
    }

    public override run(context: RunningContext<WebEnv>): Promise<TaskResult> {
        const started = Promise.withResolvers<void>();
        this.#started = started;
        started.promise.catch(() => {});

        const result = super.run(context);
        result.catch(started.reject);

        return result;
    }

    protected override createServer(context: RunningContext<WebEnv>, routes: LoadedRoute[]): Bun.Server<unknown> {
        this.#server = super.createServer(context, routes);
        this.#started.resolve();

        return this.#server;
    }
}
