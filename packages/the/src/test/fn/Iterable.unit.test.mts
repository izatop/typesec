import {describe, expect, mock, test} from "bun:test";

import {fn} from "../../fn.mjs";

describe("Iterable guards", () => {
    test("recognizes synchronous iterables including empty strings", () => {
        expect(fn.isIterable("")).toBeTrue();
        expect(fn.isIterable(new Set())).toBeTrue();
        expect(fn.isIterable([1].values())).toBeTrue();
        expect(fn.isIterable({[Symbol.iterator]: 1})).toBeFalse();
        expect(fn.isIterable(null)).toBeFalse();
        expect(fn.isAsyncIterable([])).toBeFalse();
    });

    test("distinguishes async iterables from async iterators without opening the stream", () => {
        async function* values() {
            yield 1;
        }
        const open = mock(values);
        const stream = {[Symbol.asyncIterator]: open};

        expect(fn.isIterable(stream)).toBeFalse();
        expect(fn.isAsyncIterable(stream)).toBeTrue();
        expect(fn.isAsyncIterableIterator(stream)).toBeFalse();
        expect(fn.isAsyncIterableIterator({...stream, next: 1})).toBeFalse();
        expect(fn.isAsyncIterableIterator(values())).toBeTrue();
        expect(fn.isAsyncIterableIterator({next: values})).toBeFalse();
        expect(fn.isAsyncIterable(undefined)).toBeFalse();
        expect(open).not.toHaveBeenCalled();
    });
});
