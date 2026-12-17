import {async} from "@typesec/the/async";
import type z from "zod";

import type {ProcedureHandler} from "../interfaces.mjs";
import type {UseContextFn} from "../procedure.mjs";
import type {ZodSubscription} from "../subscription.mjs";
import type {Contract} from "./Contract.mjs";
import {ProcedureAsync} from "./ProcedureAsync.mjs";
import {ProcedureAsyncGenerator} from "./ProcedureAsyncGenerator.mjs";
import {ProcedureSync} from "./ProcedureSync.mjs";

/**
 * Creates a procedure from a contract.
 * You can add context middleware before you specify the handler.
 *
 * @category rpc
 */
export class ProcedureFactory<TContext, TIn extends z.ZodType, TOut extends z.ZodType> {
    readonly #contract: Contract<TIn, TOut>;

    readonly #use?: UseContextFn<any, TContext>;

    constructor(contract: Contract<TIn, TOut>, use?: UseContextFn<any, TContext>) {
        this.#contract = contract;
        this.#use = use;
    }

    /**
     * Adds middleware that changes the context before the handler receives it.
     *
     * @category rpc
     */
    public use<TNextContext>(fn: UseContextFn<TContext, TNextContext>): ProcedureFactory<TNextContext, TIn, TOut> {
        return new ProcedureFactory(this.#contract, fn);
    }

    /**
     * Creates a procedure from a handler.
     * The return type determines the kind of procedure.
     *
     * @category rpc
     */
    public create<TSubOut extends z.ZodType, TSub extends ZodSubscription<TSubOut>>(
        this: ProcedureFactory<TContext, TIn, TSub>,
        handler: ProcedureHandler<TContext, TIn, z.output<TSub>>,
    ): ProcedureAsyncGenerator<TContext, TIn, TSubOut, TSub>;
    public create(
        handler: ProcedureHandler<TContext, TIn, Promise<z.output<TOut>>>,
    ): ProcedureAsync<TContext, TIn, TOut>;
    public create(handler: ProcedureHandler<TContext, TIn, z.output<TOut>>): ProcedureSync<TContext, TIn, TOut>;
    public create(this: ProcedureFactory<TContext, TIn, any>, handler: ProcedureHandler<TContext, TIn, any>): any {
        const contract = this.#contract;
        const use = this.#use;

        if ("subscriptionItem" in contract.config.output) {
            if (!use) {
                return new ProcedureAsyncGenerator(contract, handler);
            }

            return new ProcedureAsyncGenerator(contract, async function* (args) {
                yield* handler({...args, context: await use(args.context)});
            });
        }

        if (use) {
            return new ProcedureAsync(contract, async (args) => handler({...args, context: await use(args.context)}));
        }

        return async.isAsyncFunction(handler)
            ? new ProcedureAsync(contract, handler)
            : new ProcedureSync(contract, handler);
    }
}
