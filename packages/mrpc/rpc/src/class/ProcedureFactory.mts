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
 * Creates a procedure for a contract in steps: first the middleware, then the handler.
 * To get a factory, call `procedure` without a handler.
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
     * Adds middleware that creates the context of the handler.
     * The middleware functions run in the order of the calls. Each one receives the context that the previous one
     * returned. If one fails, the next functions and the handler do not run.
     *
     * @category rpc
     */
    public use<TNextContext>(fn: UseContextFn<TContext, TNextContext>): ProcedureFactory<TNextContext, TIn, TOut> {
        const previous = this.#use;

        return new ProcedureFactory(this.#contract, previous ? async (context) => fn(await previous(context)) : fn);
    }

    /**
     * Creates a procedure from a handler that returns a value, a promise or an async generator.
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
