import {hostname} from "node:os";

import {detectRuntime} from "@typesec/the/env";
import type {Rec} from "@typesec/the/type";

import {type TracerOptions} from "./interfaces.mjs";

/**
 * Reads the tracer options from the environment when the module loads.
 * `TRACE` enables stack frames.
 * The length of `VERBOSE` sets the output level.
 * Without `VERBOSE`, the level is 2.
 * In test mode, tracing stays off unless you set `TRACE_TESTS`.
 *
 * @category tracing
 */
export const options: TracerOptions = {
    /**
     * Controls the display of stack frames with each line.
     *
     * @category tracing
     */
    trace: Boolean(process.env["TRACE"]),
    /**
     * Indicates if all output is off.
     *
     * @category tracing
     */
    disabled: process.env.NODE_ENV === "test" && !process.env["TRACE_TESTS"],
    /**
     * The highest output level that the tracer shows.
     *
     * @category tracing
     */
    verbose: process.env["VERBOSE"]?.length ?? 2,
    /**
     * The tags on each line, for example the process identifier and host name.
     *
     * @category tracing
     */
    tags: getTags(),
};

function getTags(): Rec<string, string> {
    switch (detectRuntime()) {
        case "bun":
        case "node":
            return {
                pid: `${process.pid}`,
                hostname: hostname(),
            };
    }

    return {};
}
