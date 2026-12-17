import {fn} from "@typesec/the/fn";
import z from "zod";

/**
 * A contract output that encodes and decodes one subscription item at a time.
 *
 * @category rpc
 */
export type ZodSubscription<S extends z.ZodType> = z.ZodType<
    AsyncIterableIterator<z.output<S>>,
    AsyncIterableIterator<z.input<S>>
> & {readonly subscriptionItem: S};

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
 * Defines a subscription that validates each item as the consumer reads it.
 * Use a bidirectional item codec if the wire and handler types differ.
 *
 * @category rpc
 * @example contract({input: z.string(), output: subscription(z.number())})
 */
export function subscription<S extends z.ZodType>(schema: S): ZodSubscription<S> {
    const codec = z.codec(iteratorSchema<z.input<S>>(), iteratorSchema<z.output<S>>(), {
        decode: (source) => mapStream(source, (value) => schema.parse(value)),
        encode: (source) => mapStream(source, (value) => schema.encode(value)),
    });

    return Object.assign(codec, {subscriptionItem: schema});
}
