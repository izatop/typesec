import {afterAll, beforeAll, describe, expect, it} from "bun:test";

import {runtime} from "@typesec/runtime";

import packageJson from "../package.json" with {type: "json"};
import {web} from "../web.mts";

describe("WebUnit error handling", () => {
    const controller = runtime().spawn("Web");
    let finished: Promise<unknown>;

    beforeAll(async () => {
        finished = controller.with(() =>
            web.run({package: packageJson, env: web.resolveEnv({LISTEN: "127.0.0.1:0"}), path: "./"}),
        );

        await web.started;
    });

    afterAll(async () => {
        await controller.disposeAsync();
        await finished;
    });

    it.each([
        ["errors/invalid", 400],
        ["files/%zz", 400],
        ["errors/unpaid", 402],
        ["errors/missing", 404],
        ["errors/unexpected", 500],
        ["errors/incomplete", 500],
    ])("answers %s with the status %d and without details", async (path, status) => {
        const response = await fetch(`${web.url}${path}`);

        expect(response.status).toBe(status);
        expect(await response.text()).toBe("");
        expect(controller.size).toBe(0);
    });

    it("tells the client when to try again", async () => {
        const response = await fetch(`${web.url}errors/limited`);

        expect(response.status).toBe(429);
        expect(response.headers.get("retry-after")).toBe("20");
    });

    it("continues to serve requests after an error", async () => {
        await fetch(`${web.url}errors/unexpected`);
        const response = await fetch(`${web.url}errors/invalid?page=2`);

        expect(response.status).toBe(200);
        expect(await response.text()).toBe("2");
    });
});
