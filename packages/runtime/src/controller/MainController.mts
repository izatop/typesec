import {TaskController} from "./TaskController.mts";

export class MainController extends TaskController {
    static #instane = new this();

    constructor() {
        super();
    }

    public static singletone(): MainController {
        return this.#instane;
    }

    // #finalize(code: number, reason?: unknown): Promise<void> {
    //     try {
    //         this.abort(reason);
    //         assert(code >= 0, new AssertionException(`Unknown exit code ${code}`));

    //         if (code === 0) {
    //             logger.info("exit(?, ?)", code, reason);
    //         } else {
    //             logger.error("Unexpected exit(?, ?)", code, reason);
    //         }
    //     } catch {
    //         logger.error("Unexpected exit(?, ?)", 1, reason);
    //     }

    //     return Hostess.finalize(code);
    // }
}
