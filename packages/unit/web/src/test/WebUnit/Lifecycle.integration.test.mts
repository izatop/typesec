import {describe, expect, it} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import path from "node:path";

import {runtime} from "@typesec/runtime";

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

        // The caller releases the result, as the runtime does for its tasks. The release stops the server.
        {
            await using _server = await finished;
        }

        await expect(fetch(web.url)).rejects.toThrow();
    });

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

            {
                await using _server = await finished;
            }

            await expect(fetch("http://localhost/", {unix})).rejects.toThrow();
        } finally {
            await rm(dir, {recursive: true, force: true});
        }
    });
});
