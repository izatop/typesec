import {ApplicationException} from "@typesec/the/errors";

import type {RuntimeController} from "./RuntimeController.mjs";

/**
 * An exception for work or resources that a controller receives after shutdown starts.
 *
 * @category exception
 */
export class RuntimeClosedException extends ApplicationException {
    readonly #controller: RuntimeController;

    /** Gives access to the controller that refused the registration so the caller can observe cleanup. */
    public constructor(controller: RuntimeController) {
        super("Runtime controller is closing or closed");

        this.#controller = controller;
    }

    /**
     * The controller that refused the operation.
     * To observe cleanup, await `close()` outside its tasks and cleanup callbacks.
     *
     * @category runtime
     */
    public get controller(): RuntimeController {
        return this.#controller;
    }
}
