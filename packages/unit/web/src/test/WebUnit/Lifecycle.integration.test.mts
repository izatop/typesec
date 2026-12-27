import {describe, expect, it} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import path from "node:path";

import {runtime, use} from "@typesec/runtime";

import packageJson from "../package.json" with {type: "json"};
import {web} from "../web.mts";

describe("WebUnit lifecycle", () => {
    it("runs until its task ends and then stops the server", async () => {
        await using controller = runtime().spawn("Web");
        const finished = controller.with(() =>
            web.run({
                package: packageJson,
                env: web.resolveEnv({LISTEN: "127.0.0.1:0"}),
                path: "./",
            }),
        );

        await web.started;

        const response = await fetch(web.url);

        expect(web.ensureServer().hostname).toBe("127.0.0.1");
        expect(web.ensureServer().port).toBeGreaterThan(0);
        expect(response.status).toBe(200);
        expect(Bun.peek.status(finished)).toBe("pending");

        await controller.disposeAsync();

        expect(await finished).toBeNull();
        await expect(fetch(web.url)).rejects.toThrow();
    });

    it("stops the server when its task is aborted", async () => {
        await using controller = runtime().spawn("Web");
        const finished = controller.run(() =>
            web.run({package: packageJson, env: web.resolveEnv({LISTEN: "127.0.0.1:0"}), path: "./"}),
        );

        await web.started;
        controller.abort("Shutdown");

        expect(await finished).toBeNull();
        await expect(fetch(web.url)).rejects.toThrow();
    });

    it.each(["abort", "disposeAsync"] as const)(
        "stops the server of a nested task after %s of the topmost task",
        async (method) => {
            await using controller = runtime().spawn("Application");
            const events: string[] = [];
            const finished = controller.run(async () => {
                use().defer(async () => {
                    const running = await fetch(web.url).then(
                        () => true,
                        () => false,
                    );
                    events.push(`parent released, server running: ${running}`);
                });

                return use().run(() =>
                    web.run({package: packageJson, env: web.resolveEnv({LISTEN: "127.0.0.1:0"}), path: "./"}),
                );
            });

            await web.started;
            expect((await fetch(web.url)).status).toBe(200);

            await controller[method]();

            expect(await finished).toBeNull();
            expect(events).toEqual(["parent released, server running: false"]);
        },
    );

    it.skipIf(process.platform === "win32")("serves routes on a Unix socket", async () => {
        const dir = await mkdtemp("/tmp/typesec-web-");
        const unix = path.join(dir, "web.sock");

        try {
            await using controller = runtime().spawn("Unix");
            const finished = controller.with(() =>
                web.run({package: packageJson, env: web.resolveEnv({LISTEN: `unix:${unix}`}), path: "./"}),
            );

            await web.started;

            const response = await fetch("http://localhost/", {unix});

            expect(await response.text()).toBe("home");
            expect(web.ensureServer().port).toBeUndefined();

            await controller.disposeAsync();

            expect(await finished).toBeNull();
            await expect(fetch("http://localhost/", {unix})).rejects.toThrow();
        } finally {
            await rm(dir, {recursive: true, force: true});
        }
    });
});
