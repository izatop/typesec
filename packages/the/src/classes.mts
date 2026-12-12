import type {Rec} from "./type.mts";

/**
 * Checks required static members at compile time.
 * The function returns the original constructor with its inferred type.
 *
 * @category type
 * @example const WidgetClass = ctor.satisfies<{kind: string}>()(Widget)
 */
function satisfies<P extends Rec>() {
    return <F extends Function>(target: F & P) => {
        return target;
    };
}

/**
 * Checks class constructors against static type constraints.
 *
 * @category type
 */
export const ctor = {
    satisfies,
};

export * from "./classes/ReadonlyRef.mjs";
