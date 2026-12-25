import type {Constructor, Rec} from "@typesec/the";

import type {UnitAbstract, UnitConstructorArgs} from "./UnitAbstract.mts";

/**
 * Wraps arguments in an `args` field. The `unit` factory returns a class instance.
 *
 * @category unit
 */
export type Unit<T> = {args: T};

/**
 * Creates a unit of the specified class from its description.
 * TypeScript checks the description against the constructor. The factory calls the constructor
 * with the description and returns the instance. It does not call `run`.
 *
 * @category unit
 * @example unit(WebUnit, {indexer})
 * @see UnitAbstract
 */
export function unit<T extends Rec, TUnit extends UnitAbstract<T>>(
    ctor: Constructor<TUnit, UnitConstructorArgs<T>>,
    description: NoInfer<T>,
): TUnit {
    return new ctor(description);
}
