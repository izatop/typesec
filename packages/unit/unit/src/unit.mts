import type {Constructor, Rec} from "@typesec/the";

import type {UnitAbstract, UnitConstructorArgs} from "./UnitAbstract.mts";

/**
 * An object that holds the arguments of a unit.
 *
 * @category unit
 */
export type Unit<T> = {args: T};

/**
 * Creates a unit of the specified class from its description.
 *
 * @category unit
 * @example unit(WebUnit, {indexer, environment: {}})
 * @see UnitAbstract
 */
export function unit<T extends Rec, TUnit extends UnitAbstract<T>>(
    ctor: Constructor<TUnit, UnitConstructorArgs<T>>,
    description: NoInfer<T>,
): TUnit {
    return new ctor(description);
}
