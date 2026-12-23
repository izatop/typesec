import {describe, expect, it} from "bun:test";

import {runtime} from "@typesec/runtime";

import packageJson from "../package.json" with {type: "json"};
import {web} from "../web.mts";

describe("WebUnit lifecycle", () => {
    it("runs until its task ends and then stops the server", async () => {
        await using controller = runtime().spawn("Web");
        const finished = controller.with(() =>
            web.run({
                package: packageJson,
                environment: process.env,
                path: "./",
            }),
        );

        await web.started;
        const response = await fetch(web.url);
        expect(response.status).toBe(200);
        expect(Bun.peek.status(finished)).toBe("pending");

        await controller.disposeAsync();
        expect(await finished).toBeNull();
        await expect(fetch(web.url)).rejects.toThrow();
    });
});
