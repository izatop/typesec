import {describe, expect, it} from "bun:test";

import {isXEqualToY} from "@typesec/the/test";
import z from "zod";

import * as sam from "./index.mjs";

describe("public API", () => {
    it("builds a schema-to-transition-to-match pipeline from the entrypoint", () => {
        const StateSchema = z.discriminatedUnion("status", [
            z.object({status: z.literal("open")}),
            z.object({status: z.literal("closed")}),
        ]);
        const flow = sam.transitions(StateSchema, {
            open: {name: "Open", when: {status: "open"}, to: ["closed"]},
            closed: {name: "Closed", when: {status: "closed"}, to: []},
        });
        const render = sam.pipeline(sam.schema(StateSchema)).pipe(
            sam.match(flow, {
                open: () => "open",
                closed: () => "closed",
            }),
        );

        expect(isXEqualToY<ReturnType<typeof render.parse>, "open" | "closed">(true)).toBe(true);
        expect(render.parse({status: "open"})).toBe("open");
    });
});
