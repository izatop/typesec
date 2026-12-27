import {use} from "@typesec/runtime";
import {assert, AssertionException, type TaskResult} from "@typesec/the";
import {RunnableAbstract, type RunnableMeta, type UnitEnv} from "@typesec/unit";

import type {WorkspacePackage} from "./workspace.mts";

/** A unit that the CLI can run, whatever its settings are. */
export type RunnableUnit = RunnableAbstract<RunnableMeta, UnitEnv>;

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

/** Runs a unit in a task with the name of its package. The task releases its resources after the unit ends. */
export async function runUnit(
    unit: RunnableUnit,
    {dir, manifest}: WorkspacePackage,
    env: UnitEnv,
): Promise<TaskResult> {
    await using controller = use().spawn(manifest.name);

    return await controller.with(() => unit.run({package: manifest, path: dir, env}));
}
