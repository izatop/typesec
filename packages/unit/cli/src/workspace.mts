import path from "node:path";

import {assert, NotFoundException} from "@typesec/the";
import z from "zod";

const ManifestSchema = z.looseObject({
    name: z.string().optional(),
    exports: z.unknown().optional(),
    workspaces: z
        .union([z.array(z.string()), z.object({packages: z.array(z.string()).default([])})])
        .transform((value) => (Array.isArray(value) ? value : value.packages))
        .optional(),
});

type Manifest = z.infer<typeof ManifestSchema>;

/** A package of the workspace: its directory and the content of its `package.json`. */
export type WorkspacePackage = {
    readonly dir: string;
    readonly manifest: Manifest;
};

/**
 * Finds a package by name in the workspace that contains the directory `start`.
 * Without a workspace, only the nearest package can match.
 */
export async function findPackage(name: string, start: string): Promise<WorkspacePackage> {
    const root = await findRoot(start);

    if (root.manifest.name === name) {
        return root;
    }

    for (const dir of await findMembers(root)) {
        const manifest = await readManifest(dir);

        if (manifest?.name === name) {
            return {dir, manifest};
        }
    }

    throw new NotFoundException(`No package "${name}" in the workspace "${root.dir}"`);
}

/** Returns the nearest package with `workspaces` or, if there is none, the nearest package. */
async function findRoot(start: string): Promise<WorkspacePackage> {
    let nearest: WorkspacePackage | undefined;
    let dir = path.resolve(start);

    for (;;) {
        const manifest = await readManifest(dir);

        if (manifest?.workspaces) {
            return {dir, manifest};
        }

        if (manifest) {
            nearest ??= {dir, manifest};
        }

        const parent = path.dirname(dir);
        if (parent === dir) {
            break;
        }

        dir = parent;
    }

    assert(nearest, new NotFoundException(`No package.json in "${start}" or its parent directories`));

    return nearest;
}

async function findMembers({dir, manifest}: WorkspacePackage): Promise<string[]> {
    const patterns = manifest.workspaces ?? [];
    const excluded = patterns.filter((pattern) => pattern.startsWith("!")).map((pattern) => toGlob(pattern.slice(1)));
    const members = new Set<string>();

    for (const pattern of patterns.filter((pattern) => !pattern.startsWith("!"))) {
        for await (const file of toGlob(pattern).scan({cwd: dir})) {
            if (!file.split(path.sep).includes("node_modules") && !excluded.some((glob) => glob.match(file))) {
                members.add(path.join(dir, path.dirname(file)));
            }
        }
    }

    return [...members].sort();
}

function toGlob(pattern: string): Bun.Glob {
    return new Bun.Glob(path.posix.join(pattern, "package.json"));
}

async function readManifest(dir: string): Promise<Manifest | undefined> {
    const file = Bun.file(path.join(dir, "package.json"));

    return (await file.exists()) ? ManifestSchema.parse(await file.json()) : undefined;
}
