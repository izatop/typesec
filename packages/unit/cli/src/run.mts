import {runtime, use} from "@typesec/runtime";
import {assert, AssertionException, type TaskResult} from "@typesec/the";
import {type EnvironmentMap, RunnableAbstract, type RunnableMeta} from "@typesec/unit";

import type {WorkspacePackage} from "./workspace.mts";

type RunnableUnit = RunnableAbstract<RunnableMeta>;

/** Imports the entry point of a package and returns the only runnable unit among its exports. */
export async function loadUnit({dir, manifest}: WorkspacePackage): Promise<RunnableUnit> {
    // A package can import itself by name only through `exports`. Otherwise its directory selects the entry point.
    const entry = Bun.resolveSync(manifest.exports && manifest.name ? manifest.name : dir, dir);
    const module: Record<string, unknown> = await import(entry);
    const units = new Set(Object.values(module).filter((value) => value instanceof RunnableAbstract));
    const [unit] = units;

    assert(
        unit && units.size === 1,
        new AssertionException(`"${entry}" must export one runnable unit, but it exports ${units.size}`),
    );

    return unit;
}

/** Resolve each override against the same process snapshot, independent of declaration order. */
function resolveEnv(environment?: EnvironmentMap): Bun.Env {
    const source = Object.freeze({...Bun.env});
    const env = {...source};

    for (const [key, resolver] of Object.entries(environment ?? {})) {
        const value = typeof resolver === "function" ? resolver(source[key], source) : resolver;

        if (value == null) {
            delete env[key];
        } else {
            env[key] = value;
        }
    }

    return env;
}

/**
 * Runs a unit in a task of its own and ends the task when the runtime receives an exit signal.
 * An abort of the runtime does not reach its child tasks, so a unit that waits for its task would never stop.
 */
export async function runUnit(unit: RunnableUnit, {dir, manifest}: WorkspacePackage): Promise<TaskResult> {
    await using controller = use().spawn(manifest.name);
    let closing: Promise<void> | undefined;

    const close = () => {
        closing = controller.disposeAsync();
    };

    runtime().signal.addEventListener("abort", close, {once: true});
    controller.defer(() => runtime().signal.removeEventListener("abort", close));

    const result = await controller.with(() =>
        unit.run({package: manifest, path: dir, env: resolveEnv(unit.meta.environment)}),
    );

    await closing;

    return result;
}
