import {mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

/** The command for the test process. The options are `bun`, `bun --hot`, `bun --watch` and `bun test`. */
export type FixtureMode = "plain" | "hot" | "watch" | "test";

/** The result of the test process. The value `killed` indicates that the process exceeded the time limit. */
export type FixtureOutcome = {code: number | null; signal: NodeJS.Signals | number | null; killed: boolean};

/** A Bun process that runs a temporary file. Lines with the `@@` prefix identify test events. */
export type Fixture = AsyncDisposable & {
    /**
     * Returns the event lines without the `@@` prefix. If you specify a name, the result contains only the
     * text after that name.
     */
    events(name?: string): readonly string[];
    /**
     * Returns the next line that matches `event` or starts with `event` and a space. The search continues
     * after the previous match.
     */
    next(event: string): Promise<string>;
    /** Waits until the standard error stream of the process contains `text`. */
    failure(text: string): Promise<void>;
    /** Writes the specified source or the original source to the file again. Bun detects the change. */
    save(source?: string): void;
    /** Sends the process a signal. */
    signal(signal: NodeJS.Signals): void;
    /** Waits for the process to stop and for the reader to collect all output. */
    readonly exited: Promise<FixtureOutcome>;
};

const src = `${import.meta.dir}/../..`;

/**
 * Supplies the initial JavaScript code for each test. It imports the core modules by absolute path and
 * provides `emit(event)` for communication with the parent. JavaScript keeps imports that have only side
 * effects.
 */
export const prelude = `
    import {lifecycle} from ${JSON.stringify(`${src}/runtime/controller/lifecycle.mts`)};
    import {store} from ${JSON.stringify(`${src}/runtime/controller/hmr.mts`)};
    import {main} from ${JSON.stringify(`${src}/runtime/main.mts`)};
    import {runtime} from ${JSON.stringify(`${src}/runtime/runtime.mts`)};
    import {resolve, service, unload} from ${JSON.stringify(`${src}/service/fn.mts`)};

    const emit = (event) => console.log("@@" + event);
    const generation = store.reloadCount;
`;

/**
 * Stops the child if the test runner stops. The watcher uses a string to avoid references to earlier
 * generations after a reload. It does not keep the process active.
 */
const watchdog = (parent: number) => `
    globalThis.watchdog ??= setInterval(new Function("process.ppid === ${parent} || process.kill(process.pid, 9)"), 250);
    globalThis.watchdog.unref();
`;

const flags = {plain: [], hot: ["--hot", "--no-clear-screen"], watch: ["--watch", "--no-clear-screen"], test: ["test"]};

/**
 * Starts a Bun process with a temporary file. No timer keeps the child active. If the process continues for
 * more than three seconds, the test stops it and reports `killed`.
 */
export function fixture(entry: string, mode: FixtureMode): Fixture {
    const dir = mkdtempSync(join(tmpdir(), "typesec-fixture-"));
    const file = join(dir, mode === "test" ? "entry.test.mjs" : "entry.mjs");
    const write = (source: string) => writeFileSync(file, watchdog(process.pid) + source);
    write(entry);

    const child = Bun.spawn({cmd: [process.execPath, ...flags[mode], file], cwd: dir, stdout: "pipe", stderr: "pipe"});
    let killed = false;
    const timer = setTimeout(() => {
        killed = true;
        child.kill(9);
    }, 3000);

    const lines: string[] = [];
    let errors = "";
    let done = false;
    const wake = new Set<() => void>();
    const notify = () => {
        for (const check of wake) {
            check();
        }
    };

    const read = async (stream: ReadableStream<Uint8Array>, take: (text: string) => void) => {
        const decoder = new TextDecoder();
        for await (const chunk of stream) {
            take(decoder.decode(chunk, {stream: true}));
            notify();
        }
    };

    let buffer = "";
    const exited = Promise.all([
        child.exited,
        read(child.stdout, (text) => {
            const parts = (buffer + text).split("\n");
            buffer = parts.pop() ?? "";
            lines.push(...parts.filter((line) => line.startsWith("@@")).map((line) => line.slice(2)));
        }),
        read(child.stderr, (text) => void (errors += text)),
    ])
        .then((): FixtureOutcome => ({code: child.exitCode, signal: child.signalCode, killed}))
        .finally(() => {
            clearTimeout(timer);
            done = true;
            notify();
        });

    /**
     * Returns the value from `found`. If the process stops before a match, the promise rejects with the output
     * so far.
     */
    const wait = <T,>(what: string, found: () => {value: T} | undefined): Promise<T> =>
        new Promise((resolve, reject) => {
            const check = () => {
                const match = found();
                if (match) {
                    wake.delete(check);
                    resolve(match.value);
                } else if (done) {
                    wake.delete(check);
                    reject(new Error(`ended before ${what}: ${JSON.stringify(lines)}\n${errors}`));
                }
            };

            wake.add(check);
            check();
        });

    let cursor = 0;
    let saves = 0;

    return {
        exited,
        events: (name) =>
            name === undefined
                ? lines
                : lines.filter((line) => line.startsWith(`${name} `)).map((line) => line.slice(name.length + 1)),
        next: (event) =>
            wait(`@@${event}`, () => {
                const index = lines.findIndex(
                    (line, i) => i >= cursor && (line === event || line.startsWith(`${event} `)),
                );
                if (index < 0) return undefined;

                cursor = index + 1;

                return {value: lines[index]!};
            }),
        failure: (text) =>
            wait(`stderr ${JSON.stringify(text)}`, () => (errors.includes(text) ? {value: undefined} : undefined)),
        save: (source = entry) => write(`${source}\n// save ${++saves}\n`),
        signal: (signal) => void child.kill(signal),
        async [Symbol.asyncDispose]() {
            if (child.exitCode === null && child.signalCode === null) child.kill(9);

            await exited.catch(() => undefined);
            rmSync(dir, {recursive: true, force: true});
        },
    };
}
