import {als} from "../als.mts";
import {TaskController} from "./TaskController.mts";

/**
 * Root task controller that resolves the active task context and delegates shutdown to the environment host.
 *
 * @category runtime
 */
export class MainController extends TaskController {
    static #instane = new this();

    constructor() {
        super();
    }

    /**
     * Returns the shared root controller. On an instance, useStore() returns the current task controller or that instance.
     *
     * @category runtime
     */
    public static useStore(): MainController {
        return this.#instane;
    }

    /**
     * Returns the task controller in the current async context, falling back to this root controller.
     *
     * @category runtime
     */
    public useStore(): TaskController {
        return als.getStore() ?? this;
    }

    /**
     * Asks the active environment host to release this runtime.
     *
     * @category runtime
     */
    public release(): Promise<void> {
        const {host} = Hostess.use();

        return host.release(this);
    }
}
