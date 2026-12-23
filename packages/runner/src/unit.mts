export type Unit<T> = {args: T};

export function unit<T>(args: T): Unit<T> {
    return {args};
}
