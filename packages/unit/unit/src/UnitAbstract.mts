import type {Rec} from "@typesec/the";

/**
 * The constructor arguments of a unit class.
 *
 * @category unit
 */
export type UnitConstructorArgs<T extends Rec> = [description: T];

/**
 * Stores the description of a unit.
 * Extend this class to define a kind of unit.
 *
 * @category unit
 * @see unit
 */
export abstract class UnitAbstract<T extends Rec> {
    readonly #description: T;

    constructor(...args: UnitConstructorArgs<T>) {
        const [description] = args;
        this.#description = description;
    }

    /**
     * Returns the description that the unit received at creation.
     *
     * @category unit
     */
    public get description(): T {
        return this.#description;
    }
}
