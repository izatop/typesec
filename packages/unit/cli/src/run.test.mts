import {afterEach, beforeEach, describe, expect, test} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {index, RunnableAbstract, type RunnableMeta, type RunningContext, unit} from "@typesec/unit";

import {loadUnit, runUnit} from "./run.mjs";

const app = path.join(import.meta.dir, "test/app/app.mts");

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "unit-cli-"));
});

afterEach(async () => {
    await rm(dir, {recursive: true, force: true});
});

async function load(manifest: {name: string; exports?: unknown; module?: string}, source: string) {
    await Bun.write(path.join(dir, "package.json"), JSON.stringify(manifest));
    await Bun.write(path.join(dir, "main.mts"), source);

    return loadUnit({dir, manifest: manifest});
}

describe("loadUnit", () => {
    test.each([{exports: {".": "./main.mts"}}, {module: "./main.mts"}])(
        "loads the entry point of %j",
        async (entry) => {
            const unit = await load({name: "@app/web", ...entry}, `export {app, app as default} from "${app}";`);

            expect(unit).toBeInstanceOf(RunnableAbstract);
        },
    );

    test("rejects a package without a runnable unit", async () => {
        const loading = load({name: "@app/web", module: "./main.mts"}, "export const app = {};");

        await expect(loading).rejects.toThrow("must export one runnable unit, but it exports 0");
    });

    test("rejects a package with several units", async () => {
        const source = `import {app} from "${app}";
            export const first = app;
            export const second = new app.constructor(app.meta);`;

        const loading = load({name: "@app/web", module: "./main.mts"}, source);

        await expect(loading).rejects.toThrow("must export one runnable unit, but it exports 2");
    });
});

class Probe extends RunnableAbstract<RunnableMeta> {
    received?: Bun.Env;

    public async run({env}: RunningContext): Promise<null> {
        this.received = env;

        return null;
    }
}

describe("runUnit", () => {
    const indexer = index(import.meta);

    test("resolves each entry from the original environment without changing the process", async () => {
        const original = Bun.env.NODE_ENV;
        const zone = Bun.env.TZ;
        const probe = unit(Probe, {
            indexer,
            environment: {
                NODE_ENV: "local",
                TZ: (value, env) => `${env.NODE_ENV}/${value}`,
            },
        });

        await runUnit(probe, {dir, manifest: {name: "probe"}});

        expect(probe.received?.NODE_ENV).toBe("local");
        expect(probe.received?.TZ).toBe(`${original}/${zone}`);
        expect(Bun.env.NODE_ENV).toBe(original);
        expect(Bun.env.TZ).toBe(zone);
    });

    test("removes nullish results and preserves empty strings", async () => {
        const probe = unit(Probe, {indexer, environment: {NODE_ENV: () => null, TZ: () => ""}});

        await runUnit(probe, {dir, manifest: {name: "probe"}});

        expect(probe.received).not.toHaveProperty("NODE_ENV");
        expect(probe.received?.TZ).toBe("");
    });

    test("does not run after a resolver throws", async () => {
        const probe = unit(Probe, {
            indexer,
            environment: {
                TZ: () => {
                    throw new Error("invalid zone");
                },
            },
        });

        await expect(runUnit(probe, {dir, manifest: {name: "probe"}})).rejects.toThrow("invalid zone");

        expect(probe.received).toBeUndefined();
    });
});
