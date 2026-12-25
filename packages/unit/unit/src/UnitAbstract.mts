import type {Rec} from "@typesec/the";

import type {EnvironmentMap} from "./bundled/interfaces.mjs";

/**
 * The constructor arguments of a unit class.
 *
 * @category unit
 */
export type UnitConstructorArgs<T extends Rec> = [meta: T];

/**
 * Settings available to every unit, including units with their own meta type.
 * The CLI resolves the optional environment overrides before calling `run`.
 *
 * @category unit
 * @see EnvironmentMap
 */
export type UnitMeta = {
    environment?: EnvironmentMap;
};

/**
 * Stores the meta of a unit.
 * Extend this class to define a kind of unit.
 *
 * @category unit
 * @see unit
 */
export abstract class UnitAbstract<U extends Rec, T extends U & UnitMeta = U & UnitMeta> {
    readonly #meta: T;

    constructor(...args: UnitConstructorArgs<T>) {
        const [meta] = args;
        this.#meta = meta;
    }

    /**
     * Returns the meta that the unit received at creation.
     *
     * @category unit
     */
    public get meta(): T {
        return this.#meta;
    }
}
