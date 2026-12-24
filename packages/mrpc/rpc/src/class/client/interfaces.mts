import type {Rec} from "@typesec/the/type";

import type {Domain} from "../../interfaces.mjs";
import type {Contract} from "../Contract.mjs";

/**
 * A promise of the result for the procedures that a query selects from a domain.
 *
 * @category rpc
 */
export type PendingQuery<TDomain extends Domain<any, any>, Q extends PendingQueryRef<Domain.Infer<TDomain>>> = Promise<
    ClientResult<Domain.Infer<TDomain>, Q>
>;

/**
 * A query that selects procedures and can omit their inputs, for example `{strings: {count: []}}`.
 *
 * @category rpc
 */
export type PendingQueryRef<T extends Rec<string, unknown>> = {
    [K in keyof T & string]?: T[K] extends Contract<any, any>
        ? [T[K]["config"]["input"]["_zod"]["output"]?]
        : T[K] extends Rec
          ? PendingQueryRef<T[K]>
          : never;
};

/**
 * A query with inputs for only the procedures that a `PendingQueryRef` selects.
 *
 * @category rpc
 */
export type PendingQueryFilter<T extends Rec<string, unknown>, P extends PendingQueryRef<T>> = {
    [K in keyof T & keyof P]: T[K] extends Contract<any, any>
        ? [T[K]["config"]["input"]["_zod"]["output"]]
        : T[K] extends Rec
          ? P[K] extends Rec
              ? PendingQueryFilter<T[K], P[K]>
              : never
          : never;
};

/**
 * A query that selects procedures from a domain and supplies their inputs.
 * Each procedure takes a tuple with one input. Use `[null]` when the contract omits its input schema.
 * The tuple distinguishes a procedure from a nested branch.
 *
 * @category rpc
 */
export type ClientQuery<T extends Rec<string, unknown>> = {
    [K in keyof T & string]?: T[K] extends Contract<any, any>
        ? [T[K]["config"]["input"]["_zod"]["output"]]
        : T[K] extends Rec
          ? ClientQuery<T[K]>
          : never;
};

/**
 * The result type of one procedure in a response.
 * A response always has a value, so `null` replaces `undefined`.
 *
 * @category rpc
 */
export type ProcedureResult<T> = undefined extends T ? Exclude<T, undefined | void> | null : T;

/**
 * The results of a query, in a tree with the same shape as the query.
 * Each contract specifies the output type. If a procedure returns no value, its result is `null`.
 *
 * @category rpc
 */
export type ClientResult<T extends Rec<string, unknown>, Q extends Rec<string, unknown>> = {
    [K in keyof T & keyof Q]: T[K] extends Contract<any, any>
        ? ProcedureResult<T[K]["config"]["output"]["_zod"]["output"]>
        : T[K] extends Rec
          ? Q[K] extends Rec
              ? ClientResult<T[K], Q[K]>
              : never
          : never;
};
