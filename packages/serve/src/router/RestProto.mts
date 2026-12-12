import type {KeyOf} from "@typesec/the";

import {type ServeInput, ServeProto} from "../index.mjs";
import type {RestTransforms} from "./interfaces.mjs";

/**
 * Gives the route handler access to the HTTP request and the transforms for the route.
 *
 * @category http
 */
export class RestProto<TTransform extends RestTransforms> extends ServeProto {
    readonly #transforms: TTransform;

    constructor(input: ServeInput, schema: TTransform) {
        super(input);
        this.#transforms = schema;
    }

    /**
     * Runs one declared transform over the request and returns its parsed value.
     *
     * @category http
     * @example proto.parse("args") // the key declared through Router.use
     */
    public parse<K extends KeyOf<TTransform, string>>(key: K): ReturnType<TTransform[K]> {
        return this.#transforms[key]?.(this.input);
    }
}
