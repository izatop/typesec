import {afterEach, beforeEach, describe, expect, test} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {index, RunnableAbstract, type RunnableMeta, type RunningContext, unit} from "@typesec/unit";

import {loadUnit, runUnit} from "./helpers.mjs";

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
    test("passes the package and the resolved environment to the unit", async () => {
        const probe = unit(Probe, {indexer: index(import.meta)});
        const env = probe.resolveEnv({SHUTDOWN_TIMEOUT: "50s"});

        await runUnit(probe, {dir, manifest: {name: "probe"}}, env);

        expect(probe.received).toBe(env);
    });
});
