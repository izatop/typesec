import {afterAll, beforeAll, describe, expect, it} from "bun:test";

import {runtime} from "@typesec/runtime";

import packageJson from "../package.json" with {type: "json"};
import {web} from "../web.mts";

describe("WebUnit routing", () => {
    const controller = runtime().spawn("Web");
    let finished: Promise<unknown>;

    beforeAll(async () => {
        finished = controller.with(() =>
            web.run({
                package: packageJson,
                env: web.resolveEnv({LISTEN: "127.0.0.1:0"}),
                path: "./",
            }),
        );

        await web.started;
    });

    afterAll(async () => {
        await controller.disposeAsync();
        await finished;
    });

    it("serves the index route", async () => {
        const response = await fetch(`${web.url}`);

        expect(response.status).toBe(200);
        expect(await response.text()).toBe("home");
    });

    it("passes the method and body through asynchronous steps", async () => {
        const response = await fetch(`${web.url}/echo`, {method: "POST", body: "payload"});

        expect(response.status).toBe(201);
        expect(await response.json()).toEqual({method: "POST", body: "payload"});
    });

    it("matches a dynamic segment and ignores the query", async () => {
        const first = await fetch(`${web.url}/users/42?tab=posts`);
        const second = await fetch(`${web.url}/users/ada`);

        expect(await first.json()).toEqual({id: "42"});
        expect(await second.json()).toEqual({id: "ada"});
    });

    it("selects a file by method", async () => {
        const list = await fetch(`${web.url}/users`);
        const created = await fetch(`${web.url}/users`, {method: "POST"});
        const head = await fetch(`${web.url}/users`, {method: "HEAD"});
        const rejected = await fetch(`${web.url}/users`, {method: "DELETE"});

        expect(await list.text()).toBe("list");
        expect(await created.text()).toBe("created");
        expect(head.status).toBe(200);
        expect(rejected.status).toBe(405);
        expect(rejected.headers.get("allow")).toBe("GET, HEAD, POST");
    });

    it("sends OPTIONS to the catch-all route", async () => {
        const exact = await fetch(`${web.url}/users`, {method: "OPTIONS"});
        const anyMethod = await fetch(`${web.url}/users/42`, {method: "OPTIONS"});

        expect(exact.status).toBe(204);
        expect(anyMethod.status).toBe(204);
    });

    it("passes the decoded rest of the path", async () => {
        const response = await fetch(`${web.url}/files/a/b%20c`);

        expect(await response.json()).toEqual({path: "a/b c"});
    });

    it("serves a directory under its alias", async () => {
        const alias = await fetch(`${web.url}/.well-known/security.txt`);
        const original = await fetch(`${web.url}/well-known/security.txt`);

        expect(await alias.text()).toBe("Contact: mailto:security@example.com");
        expect(original.status).toBe(404);
    });

    it("answers 404 to an unknown path", async () => {
        const response = await fetch(`${web.url}/missing`);

        expect(response.status).toBe(404);
    });

    it("handles each request in its own child of the unit task", async () => {
        const response = await fetch(`${web.url}/context`);

        expect(await response.json()).toHaveProperty("level", controller.stack.level + 1);
        expect(controller.size).toBe(0);
    });
});
