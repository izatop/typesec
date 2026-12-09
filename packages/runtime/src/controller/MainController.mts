import {als} from "../als.mts";
import {TaskController} from "./TaskController.mts";

export class MainController extends TaskController {
    static #instane = new this();

    constructor() {
        super();
    }

    public static useStore(): MainController {
        return this.#instane;
    }

    public useStore(): TaskController {
        return als.getStore() ?? this;
    }

    public release(): Promise<void> {
        const {host} = Hostess.use();

        return host.release(this);
    }
}
