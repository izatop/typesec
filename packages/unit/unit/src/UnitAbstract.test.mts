import {describe, expect, it} from "bun:test";

import {isXEqualToY, isXExtendsOfY} from "@typesec/the/test";
import z from "zod";

import {index, RunnableAbstract, type RunnableMeta, type RunningContext} from "./bundled/runnable/index.mts";
import {ShutdownTimeoutSchema, UnitEnvSchema} from "./schema.mts";
import {TestUnit} from "./test/TestUnit.mts";
import {unit} from "./unit.mts";
import type {UnitConstructorArgs, UnitMeta} from "./UnitAbstract.mts";

const WorkerEnvSchema = UnitEnvSchema.extend({
    SHUTDOWN_TIMEOUT: ShutdownTimeoutSchema.default("5m"),
    CONCURRENCY: z.coerce.number().int().positive().default(4),
});

type WorkerEnv = z.output<typeof WorkerEnvSchema>;

class WorkerUnit extends RunnableAbstract<RunnableMeta, WorkerEnv> {
    constructor(meta: RunnableMeta & UnitMeta) {
        super(meta, WorkerEnvSchema);
    }

    public async run({env}: RunningContext<WorkerEnv>): Promise<null> {
        expect(isXEqualToY<typeof env.CONCURRENCY, number>(true)).toBeTrue();

        return null;
    }
}

const indexer = index(import.meta);

describe("resolveEnv", () => {
    it("resolves each entry from the original environment without changing the process", () => {
        const before = {...Bun.env};
        const env = unit(TestUnit, {
            payload: 1,
            environment: {NODE_ENV: "local", TZ: (value, source) => `${source.NODE_ENV}/${value}`},
        }).resolveEnv();

        expect(env.NODE_ENV).toBe("local");
        expect(env.TZ).toBe(`${before.NODE_ENV}/${before.TZ}`);
        expect({...Bun.env}).toEqual(before);
    });

    it("removes nullish results and preserves empty strings", () => {
        const env = unit(TestUnit, {payload: 1, environment: {NODE_ENV: () => null, TZ: () => ""}}).resolveEnv();

        expect(env).not.toHaveProperty("NODE_ENV");
        expect(env.TZ).toBe("");
    });

    it("passes the error of a resolver to the caller", () => {
        const broken = unit(TestUnit, {
            payload: 1,
            environment: {
                TZ: () => {
                    throw new Error("invalid zone");
                },
            },
        });

        expect(() => broken.resolveEnv()).toThrow("invalid zone");
    });

    it("prefers overrides to the meta and ignores undefined overrides", () => {
        const test = unit(TestUnit, {payload: 1, environment: {SHUTDOWN_TIMEOUT: "5m"}});

        expect(test.resolveEnv({SHUTDOWN_TIMEOUT: "50s"}).SHUTDOWN_TIMEOUT).toBe("50s");
        expect(test.resolveEnv({SHUTDOWN_TIMEOUT: undefined}).SHUTDOWN_TIMEOUT).toBe("5m");
    });

    it("applies the defaults and conversions of the unit after the overrides", () => {
        const defaults = unit(WorkerUnit, {indexer}).resolveEnv();
        const custom = unit(WorkerUnit, {indexer, environment: {SHUTDOWN_TIMEOUT: "10s"}}).resolveEnv({
            CONCURRENCY: "8",
        });

        expect(defaults).toMatchObject({SHUTDOWN_TIMEOUT: "5m", CONCURRENCY: 4});
        expect(custom).toMatchObject({SHUTDOWN_TIMEOUT: "10s", CONCURRENCY: 8});
        expect(custom["PATH"]).toBe(Bun.env.PATH);
    });

    it("rejects a value that does not fit the schema of the unit", () => {
        const worker = unit(WorkerUnit, {indexer});

        expect(() => worker.resolveEnv({CONCURRENCY: "many"})).toThrow(z.ZodError);
    });
});

describe("UnitConstructorArgs", () => {
    it("requires a schema only for an environment that differs from the default", () => {
        type Default = UnitConstructorArgs<RunnableMeta>;
        type Custom = UnitConstructorArgs<RunnableMeta, WorkerEnv>;

        expect(isXExtendsOfY<[RunnableMeta], Default>(true)).toBeTrue();
        expect(isXExtendsOfY<[RunnableMeta], Custom>(false)).toBeFalse();
    });
});

describe("ShutdownTimeoutSchema", () => {
    it.each(["500ms", "50s", "5m", "1h", "596h"])("accepts %s", (value) => {
        expect(ShutdownTimeoutSchema.parse(value) as string).toBe(value);
    });

    it.each(["", "50", "5M", "1D", "1.5s", "0s", "-5s", "50 s", "597h"])("rejects %j", (value) => {
        expect(() => ShutdownTimeoutSchema.parse(value)).toThrow("SHUTDOWN_TIMEOUT");
    });
});
