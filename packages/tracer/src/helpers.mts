import {relative} from "node:path/posix";

import {type TracerStackLine} from "./interfaces.mjs";

const lineMatch = /([^\s]+)\s\((.+):(\d+):(\d+)\)/;
const {pathname} = new URL(import.meta.url);

/**
 * Parses one raw stack frame into its name, file, line and column.
 *
 * @category tracing
 */
export function parseLine(str: string): TracerStackLine {
    const [, name, file, line, position] = str.match(lineMatch) ?? [void 0, "unknown", "unknown", 0, 0];

    return {
        name,
        file,
        line: +line,
        position: +position,
        relative: relative(pathname, file.replace("file://", "")).replace(/\.\.\//g, ""),
    };
}

/**
 * Returns the current call stack without the frames from the tracer.
 *
 * @category tracing
 */
export function getCallStack(): TracerStackLine[] {
    const err = new Error();
    Error.captureStackTrace(err, getCallStack);
    const stack = err.stack?.split(/\s+at\s+/) ?? [];

    return stack.slice(3).map(parseLine);
}
