import {describe, expect, test} from "bun:test";

import {createStrict, detectRuntime} from "../../env.mjs";

describe("env", () => {
    test("createStrict uses defaults and rejects missing required variables", () => {
        type StrictEnv = {
            required: string;
            optional?: string;
        };

        const env1 = createStrict<StrictEnv>({required: "default"}, {});

        expect(env1.required).toBe("default");

        expect(() => createStrict<StrictEnv>({required: true}, {})).toThrowError();

        const env2 = createStrict<StrictEnv>({required: true}, {required: "required"});

        expect(env2.required).toBe("required");
        expect(env2.get("required")).toBe("required");
        expect(env2.pick(["required"])).toEqual({required: "required"});
    });

    test("createStrict rejects blank required values", () => {
        type StrictEnv = {
            required: string;
        };

        expect(() => createStrict<StrictEnv>({required: true}, {required: ""})).toThrowError(
            "Variables should be defined: required",
        );
    });

    test("detectRuntime identifies Bun", () => {
        expect(detectRuntime()).toBe("bun");
    });

    test.each([
        ["node", {process: {versions: {node: "test"}}, window: {}}],
        ["browser", {window: {}}],
        ["unknown", {}],
    ] as const)("detectRuntime identifies %s", (expected, globals) => {
        const host = globalThis;
        let detected;

        try {
            Object.defineProperty(host, "globalThis", {value: globals});
            detected = detectRuntime();
        } finally {
            Object.defineProperty(host, "globalThis", {value: host});
        }

        expect(detected).toBe(expected);
    });
});
