import {RuntimeController} from "./RuntimeController.mts";

/**
 * Starts the root controller for this runtime generation.
 *
 * @category runtime
 */
export const lifecycle = RuntimeController.start();
