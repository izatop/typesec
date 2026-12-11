import {describe, expect, test} from "bun:test";
import {resolve} from "node:path";

import {runtime} from "@typesec/core";
import {toAsyncDisposable} from "@typesec/the/disposable";
import {getApplication} from "@typesec/unit";
import type {Server} from "bun";

import {response, ServeProto} from "../../index.mjs";

describe("Main", () => {
    test("Server", async () => {
        using controller = runtime.use().clone();

        const path = resolve(import.meta.dirname, "../../test/app");
        const app = getApplication(await import("../../test/index.mjs"));
        const ready = Promise.withResolvers<Server<undefined>>();
        let startedServer: Server<undefined> | undefined;

        const running = runtime.run(
            () =>
                app.proto.run({
                    path,
                    ready: () => {
                        const server = ServeProto.instances.at(-1);
                        if (!server) {
                            throw new Error("Server instance was not registered");
                        }

                        startedServer = server;
                        ready.resolve(server);
                    },
                }),
            controller,
        );

        await using _cleanup = toAsyncDisposable(async () => {
            controller.abort();

            try {
                await running;
            } finally {
                await startedServer?.stop();

                if (startedServer) {
                    const index = ServeProto.instances.indexOf(startedServer);

                    if (index !== -1) ServeProto.instances.splice(index, 1);
                }

                await controller.close();
            }
        });

        const server = await Promise.race([
            ready.promise,
            running.then(() => {
                throw new Error("Server stopped before becoming ready");
            }),
        ]);
        const url = (pathname: string) => new URL(pathname, server.url).href;

        const r200 = await fetch(new Request(url("/")));
        expect(r200.status).toBe(200);

        const r404 = await fetch(new Request(url("/404")));
        expect(r404.status).toBe(404);

        const userId = await fetch(new Request(url("/user/1")));
        expect(userId.status).toBe(200);
        expect(await userId.json()).toEqual({id: 1, name: "Dave"});

        const update = await fetch(
            new Request(url("/user/1/update"), {
                method: "post",
                body: JSON.stringify({name: "Mike"}),
                headers: {"content-type": "application/json"},
            }),
        );

        expect(update.status).toBe(200);
        expect(await update.json()).toEqual({id: 1, name: "Mike"});
    });

    test("Response", async () => {
        const resp = response.Json.parse(1);

        expect(resp.headers.has("content-type")).toBeTrue();
        expect(resp.headers.get("content-type")).toBe("application/json");
        expect(await resp.json()).toBe(1);
    });
});
