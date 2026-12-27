import "./hostess.mjs";

import {type Task, type TaskResult} from "@typesec/the";

import {als} from "./als.mts";
import {Heartbeat} from "./controller/Heartbeat.mts";
import {RuntimeController} from "./controller/RuntimeController.mts";
import {TaskController} from "./controller/TaskController.mjs";
import type {HostOptions} from "./hostess/HostAbstract.mts";

export type {HostOptions} from "./hostess/HostAbstract.mts";

/**
 * Runs the entry task without arguments.
 * The runtime asks the host to close after success or failure.
 * After success, the process ends when nothing keeps it alive. After a failure, it exits with code one.
 * A failure that an exit signal caused counts as success.
 * Use `shutdownTimeout` to change the time from the signal to the end of the process.
 *
 * @category runtime
 * @example await main(run, {shutdownTimeout: "50s"})
 * @see HostOptions
 */
export async function main<R extends TaskResult, T extends Task<[], R>>(fn: T, options?: HostOptions): Promise<void> {
    await RuntimeController.start(fn, options);
}

/**
 * Returns the shared runtime controller even inside a child task.
 *
 * @category runtime
 */
export function runtime(): RuntimeController {
    return RuntimeController.use();
}

/**
 * Returns the active task controller.
 * Outside a task context, the function returns the shared runtime controller.
 *
 * @category runtime
 */
export function use(): TaskController {
    return als.getStore() ?? RuntimeController.use();
}

/**
 * Returns the abort signal of the active task or the shared runtime outside a task.
 *
 * @category runtime
 * @see use
 */
export function signal(): AbortSignal {
    return use().signal;
}

/**
 * Creates a heartbeat that resolves pending watches when the selected controller is aborted or disposed.
 * The default is the active task controller. Dispose the heartbeat to resolve the watches early.
 *
 * @category runtime
 * @see watch
 * @see Heartbeat.watch
 */
export function heartbeat(controller: TaskController = use()): Heartbeat {
    return new Heartbeat(controller);
}

/**
 * Returns a promise that resolves when the selected task controller is aborted or disposed.
 * The default is the active controller. An exit signal aborts all tasks, so a task can wait for it and then return.
 * Use `heartbeat` to control when a group of watches resolves.
 *
 * @category runtime
 * @example
 * const child = runtime().spawn()
 * const closed = watch(child)
 * await child.disposeAsync()
 * await closed
 * @see signal
 */
export function watch(controller: TaskController = use()): Promise<void> {
    return heartbeat(controller).watch();
}
