import type {Fn, Rec} from "@typesec/the/type";

/**
 * The output level.
 * Level 0 includes only errors.
 * Level 1 adds warnings, level 2 adds information and level 3 adds log messages.
 *
 * @category tracing
 */
export type TracerVerbosity = 0 | 1 | 2 | 3;
/**
 * The severity levels a tracer emits.
 *
 * @category tracing
 */
export type TracerLevel = "warn" | "error" | "log" | "info";

/**
 * One parsed frame of a call stack, with a path relative to the tracer.
 *
 * @category tracing
 */
export type TracerStackLine = {
    name: string;
    file: string;
    relative: string;
    line: number;
    position: number;
};

/**
 * Options for stack traces, output level, output control and tags on each line.
 *
 * @category tracing
 */
export type TracerOptions = {
    trace: boolean;
    disabled: boolean;
    verbose: number;
    tags: Rec<string, string>;
};

/**
 * A string, a named value or an instance that supplies a label for `wrap`.
 *
 * @category tracing
 */
export type TracerWrapTarget = {name: string} | {constructor: {name: string}} | string;
/**
 * A format string and values for a tracer call.
 * They use the same format as `console`.
 *
 * @category tracing
 */
export type TracerFunctionArgs = [...args: unknown[]];
/**
 * One emit function per level.
 *
 * @category tracing
 */
export type TracerList = Rec<TracerLevel, Fn<TracerFunctionArgs>>;

/**
 * Provides one function for each output level.
 * Use `format` to prepare a message without output.
 *
 * @category tracing
 */
export type Tracer = TracerList & {
    format: Fn<TracerFunctionArgs, string>;
};
