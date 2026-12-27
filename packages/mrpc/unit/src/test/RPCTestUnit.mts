import type {RunningContext} from "@typesec/unit";
import type {LoadedRoute, WebEnv} from "@unit/web";

import {RPCUnit} from "../RPCUnit.mts";

export class RPCTestUnit extends RPCUnit {
    readonly #server = Promise.withResolvers<Bun.Server<unknown>>();

    /** Resolves when the server starts. */
    public get server(): Promise<Bun.Server<unknown>> {
        return this.#server.promise;
    }

    protected override createServer(context: RunningContext<WebEnv>, routes: LoadedRoute[]): Bun.Server<unknown> {
        const server = super.createServer(context, routes);
        this.#server.resolve(server);

        return server;
    }
}
