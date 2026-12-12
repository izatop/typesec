import {isFunction} from "radash";

import type {ContextFactory} from "./interfaces.mjs";

/**
 * Stores the application context so the service container can reuse it.
 *
 * @category protocol
 */
export class ContextResolver<TContext> {
    readonly #context: TContext;

    constructor(context: TContext) {
        this.#context = context;
    }

    /**
     * The resolved context.
     *
     * @category protocol
     */
    public get context(): TContext {
        return this.#context;
    }

    /**
     * Gets the context from a value or a factory.
     * If necessary, the method waits for the result.
     *
     * @category protocol
     */
    public static async from<TContext>(context: ContextFactory<TContext>): Promise<ContextResolver<TContext>> {
        if (isFunction(context)) {
            return this.from(context());
        }

        return new this(await context);
    }
}
