import type {Rec} from "./type.mts";

function satisfies<P extends Rec>() {
    return <F extends Function>(target: F & P) => {
        return target;
    };
}

export const ctor = {
    satisfies,
};

export * from "./classes/ReadonlyRef.mjs";
