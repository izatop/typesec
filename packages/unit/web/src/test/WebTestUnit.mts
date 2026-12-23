import {assert, AssertionException} from "@typesec/the";
import {type RunningContext} from "@typesec/unit";

import {WebUnit} from "../WebUnit.mts";

export class WebTestUnit extends WebUnit {
    #server?: Bun.Server<unknown>;

    public get url(): string {
        return this.ensureServer().url.toString();
    }

    public ensureServer(): Bun.Server<unknown> {
        assert(this.#server, new AssertionException("No server initialized"));

        return this.#server;
    }

    protected override createServer(context: RunningContext): Bun.Server<unknown> {
        this.#server = super.createServer(context);

        return this.#server;
    }
}
