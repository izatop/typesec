import type {Client, ClientQuery, ClientResult, Contract, Domain, PendingQueryFilter, PendingQueryRef} from "@mrpc/rpc";
import type {Rec} from "@typesec/the";

import {createUsePending} from "./createUsePending.mjs";

/**
 * The union of the inputs for the procedures that a query shape selects from a contract tree.
 *
 * @category react
 * @see UseQueryInput
 */
export type QueryInput<T extends Rec<string, unknown>, P extends PendingQueryRef<T>> = {
    [K in keyof T & keyof P]: T[K] extends Contract<any, any>
        ? T[K]["config"]["input"]["_zod"]["output"]
        : T[K] extends Rec<string, unknown>
          ? NonNullable<P[K]> extends PendingQueryRef<T[K]>
              ? QueryInput<T[K], NonNullable<P[K]>>
              : never
          : never;
}[keyof T & keyof P];

/**
 * The union of the inputs for the procedures that a query hook selects from its domain.
 *
 * @category react
 * @see UseQuery
 */
export type UseQueryInput<
    TDomain extends Domain<any, any>,
    P extends PendingQueryRef<Domain.Infer<TDomain>>,
> = QueryInput<Domain.Infer<TDomain>, P>;

/**
 * A hook that sends a query and returns the decoded result.
 * The shape selects procedures at compile time. Pass a one-element tuple per procedure at runtime.
 * With no argument, `update` and `lazy` reuse the last foreground query. Background changes do not replace it.
 *
 * @category react
 * @see createQuery
 */
export type UseQuery<TDomain extends Domain<any, any>, P extends PendingQueryRef<Domain.Infer<TDomain>>> = {
    <Q extends PendingQueryFilter<Domain.Infer<TDomain>, P>>(query: Q): ClientResult<Domain.Infer<TDomain>, Q>;
    /** Sends the last foreground query or the specified query and suspends the components that use the hook. */
    update<Q extends PendingQueryFilter<Domain.Infer<TDomain>, P>>(query?: Q): void;
    /** Sends the last foreground query or the specified query and keeps the previous result until the new one is ready. */
    lazy<Q extends PendingQueryFilter<Domain.Infer<TDomain>, P>>(query?: Q): void;
};

/**
 * The options of a query hook that `createQuery` creates.
 *
 * @category react
 */
export type CreateQueryOptions = {
    /** The number of milliseconds between background queries while a component uses the hook. */
    reloadTimeout?: number;
};

/**
 * Creates a hook for the selected procedures of an MRPC client.
 * The hook suspends the component until the first result is ready. If this query fails, the hook throws the error.
 * If the query changes, the hook returns the previous result until the new one is ready.
 * If a background query fails, the hook keeps the last result and does not report the error.
 * All components that use the hook share one result, even when their queries differ.
 * Create a separate hook for each independent query.
 *
 * @category react
 * @example
 * const useCount = createQuery(api, {strings: {count: []}});
 * function Count() {
 *     const {strings} = useCount({strings: {count: ["abc"]}});
 *     return strings.count;
 * }
 * @see createUsePending
 */
export function createQuery<TDomain extends Domain<any, any>, P extends PendingQueryRef<Domain.Infer<TDomain>>>(
    client: Client<TDomain>,
    _shape: P,
    options?: CreateQueryOptions,
): UseQuery<TDomain, P> {
    const query = createUsePending((query: ClientQuery<Domain.Infer<TDomain>>) => client.query(query), {
        watch: true,
        unmount: (reset) => reset(),
        reloadTimeout: options?.reloadTimeout,
    });

    return query as UseQuery<TDomain, P>;
}
