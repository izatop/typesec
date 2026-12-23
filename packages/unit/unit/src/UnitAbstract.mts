import type {Rec} from "@typesec/the";

/**
 * The constructor arguments of a unit class.
 *
 * @category unit
 */
export type UnitConstructorArgs<T extends Rec> = [meta: T];

/**
 * Stores the meta of a unit.
 * Extend this class to define a kind of unit.
 *
 * @category unit
 * @see unit
 */
export abstract class UnitAbstract<T extends Rec> {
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
