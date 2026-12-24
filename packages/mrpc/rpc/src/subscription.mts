import {fn} from "@typesec/the/fn";
import z from "zod";

import type {Schema} from "./interfaces.mjs";
import {decode, encode} from "./schema.mjs";

/**
 * A contract output that encodes and decodes one subscription item at a time.
 *
 * @category rpc
 */
export type ZodSubscription<S extends Schema> = {readonly subscriptionItem: S} & z.ZodType<
    AsyncIterableIterator<z.output<S>>,
    AsyncIterableIterator<z.input<S>>
>;

function iteratorSchema<T>() {
    return z.custom<AsyncIterableIterator<T>>(fn.isAsyncIterableIterator);
}

function mapStream<A, B>(source: AsyncIterableIterator<A>, convert: (value: A) => B): AsyncIterableIterator<B> {
    async function map(result: IteratorResult<A>): Promise<IteratorResult<B>> {
        if (result.done) {
            return result;
        }

        try {
            return {done: false, value: convert(result.value)};
        } catch (error) {
            await source.return?.();
            throw error;
        }
    }

    return {
        next: async (...args) => map(await source.next(...args)),
        return: source.return ? async (value) => map(await source.return!(value)) : undefined,
        throw: source.throw ? async (error) => map(await source.throw!(error)) : undefined,
        [Symbol.asyncIterator]() {
            return this;
        },
    };
}

/**
 * Defines an output schema that validates stream items during transport.
 * Local `Backend.query` and `Backend.createStatic` calls bypass this validation.
 * Remote subscriptions need a stream registry and a protocol with `subscribe`.
 * Use a bidirectional item codec if the wire and handler types differ.
 *
 * @category rpc
 * @example contract({input: z.string(), output: subscription(z.number())})
 */
export function subscription<S extends Schema>(schema: S): ZodSubscription<S> {
    const codec = z.codec(iteratorSchema<z.input<S>>(), iteratorSchema<z.output<S>>(), {
        decode: (source) => mapStream(source, (value) => decode(schema, value)),
        encode: (source) => mapStream(source, (value) => encode(schema, value)),
    });

    return Object.assign(codec, {subscriptionItem: schema});
}
