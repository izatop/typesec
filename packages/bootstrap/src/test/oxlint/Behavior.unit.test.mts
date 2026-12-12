import {describe, expect, test} from "bun:test";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

const checkout = path.resolve(import.meta.dir, "../../../../..");

describe("typesec/no-await-bun-expect", () => {
    test("flags only awaited Bun promise matchers, including aliases and negation", async () => {
        const directory = await mkdtemp(path.join(tmpdir(), "typesec-oxlint-"));
        const file = path.join(directory, "example.test.mts");

        try {
            await Bun.write(
                file,
                `import {expect, expect as check} from "bun:test";
import * as bun from "bun:test";
import {expect as other} from "vitest";
await expect(pending).resolves.toBe(1);
await check(pending).rejects.not.toThrow();
await bun.expect(pending).rejects.toBe(reason);
expect(pending).resolves.toBe(1);
expect(pending).rejects.toThrow();
expect(await pending).toBe(1);
await other(pending).resolves.toBe(1);
async function shadow(expect) {
    await expect(pending).rejects.toThrow();
}
export {shadow};
`,
            );

            const result = await Bun.$`bun run oxlint -c .oxlintrc.json -f json ${file}`
                .cwd(checkout)
                .quiet()
                .nothrow();

            expect(result.exitCode).toBe(1);
            const {diagnostics} = result.json();
            expect(diagnostics).toHaveLength(3);
            for (const [index, diagnostic] of diagnostics.entries()) {
                expect(diagnostic.code).toBe("typesec(no-await-bun-expect)");
                expect(diagnostic.labels[0].span.line).toBe(index + 4);
            }
        } finally {
            await rm(directory, {recursive: true, force: true});
        }
    });
});
