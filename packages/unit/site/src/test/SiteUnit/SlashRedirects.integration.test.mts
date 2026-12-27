import {afterAll, beforeAll, describe, expect, it} from "bun:test";

import {runtime} from "@typesec/runtime";

import {site} from "../site.mts";

describe("SiteUnit slash redirects", () => {
    const controller = runtime().spawn("Site");
    let finished: Promise<unknown>;
    let origin: string;

    beforeAll(async () => {
        finished = controller.with(() =>
            site.run({package: {}, env: site.resolveEnv({LISTEN: "127.0.0.1:0"}), path: "./"}),
        );
        const server = await Promise.race([site.server, finished.then(() => Promise.reject(new Error("Not started")))]);
        origin = server.url.origin;
    });

    afterAll(async () => {
        await controller.disposeAsync();
        await finished;
    });

    const send = (path: string, method = "GET") => fetch(`${origin}${path}`, {method, redirect: "manual"});

    it.each([
        ["/users/", "/users"],
        ["/users/?tab=posts&page=2", "/users?tab=posts&page=2"],
        ["/users/42/", "/users/42"],
        ["/users/a%20b/", "/users/a%20b"],
    ])("redirects %s to %s", async (from, to) => {
        const response = await send(from);

        expect(response.status).toBe(308);
        expect(response.headers.get("location")).toBe(to);
    });

    it("keeps the method in the redirect", async () => {
        const response = await fetch(`${origin}/users/`, {method: "POST", body: "payload"});

        expect(response.status).toBe(200);
        expect(response.url).toBe(`${origin}/users`);
    });

    it("does not redirect the routes themselves", async () => {
        expect(await (await send("/")).text()).toBe("home");
        expect(await (await send("/users")).text()).toBe("users");
        expect(await (await send("/users/42")).json()).toEqual({id: "42"});
    });

    it("leaves the slash to a catch-all route", async () => {
        const nested = await send("/files/a/");
        const root = await send("/files/");

        expect(await nested.json()).toEqual({path: "a/"});
        expect(await root.json()).toEqual({path: ""});
    });

    it("does not redirect an unknown address", async () => {
        const response = await send("/users/42/posts/");

        expect(response.status).toBe(404);
    });

    it("does not redirect to another site", async () => {
        const {hostname, port} = new URL(origin);
        const received = Promise.withResolvers<string>();

        // `fetch` changes the backslash before it sends the request.
        await Bun.connect({
            hostname,
            port: Number(port),
            socket: {
                open: (socket) => {
                    socket.write("GET /\\example.com/ HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n");
                },
                data: (_socket, data) => received.resolve(data.toString()),
            },
        });

        const response = await received.promise;
        expect(response).toStartWith("HTTP/1.1 308");
        expect(response).toMatch(/^location: \/example\.com\r$/im);
    });
});
