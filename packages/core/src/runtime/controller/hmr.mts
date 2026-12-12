import {AsyncLocalStorage} from "node:async_hooks";

import type {Promisify} from "@typesec/the";

import type {RuntimeController} from "./RuntimeController.mts";

/**
 * The global symbol that identifies the hot reload store.
 *
 * @category runtime
 */
export const ReloaderStoreKey = Symbol.for("@typesec/core?reload-store-key");

/**
 * The data that the process keeps across hot reloads.
 * It includes the root controller, reload count and asynchronous context.
 *
 * @category runtime
 */
export type ReloadData = {
    lifecycle?: RuntimeController;
    reloadCount: number;
    context: AsyncLocalStorage<RuntimeController>;
};

/**
 * The optional property that holds the hot reload data on the global object.
 *
 * @category runtime
 */
export type RuntimeStore = {
    [ReloaderStoreKey]?: ReloadData;
};

/**
 * The global object type with the optional hot reload store.
 *
 * @category runtime
 */
export type RuntimeGlobals = typeof globalThis & RuntimeStore;
/**
 * A reload callback that can return a value or a promise.
 *
 * @category runtime
 */
export type ReloadFunction = {
    (): Promisify<unknown>;
};

/**
 * Provides the reload count and access to the runtime controllers for hot reload.
 *
 * @category runtime
 */
export interface IReloadController {
    readonly reloadCount: number;
    readonly lifecycle: RuntimeController;
    readonly previous?: RuntimeController;
}

declare global {
    var ReloadController: IReloadController;
}

/**
 * Stores the runtime state for the process.
 * Each generation uses the same store.
 * This module initializes the store before other runtime modules read it.
 *
 * @category runtime
 */
export const store: ReloadData = ((globalThis as RuntimeGlobals)[ReloaderStoreKey] ??= {
    reloadCount: 0,
    context: new AsyncLocalStorage(),
});
