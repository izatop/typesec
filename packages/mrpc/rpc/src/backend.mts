import {Backend} from "./class/Backend.mjs";
import {type ContextualBackend, type Domain, type Implementation} from "./interfaces.mjs";

/**
 * Creates a backend that implements each contract of a domain with a procedure.
 * To use one context type for several backends, use `contextual`.
 *
 * @category rpc
 * @example backend(TestDomain, {strings: {count: procedure(StringCountContract, ({input}) => input.length)}})
 */
export function backend<
    TContext,
    TDomain extends Domain<any, any>,
    TImpl extends Implementation<TContext, Domain.Infer<TDomain>>,
>(domain: TDomain, impl: TImpl): Backend<TContext, TDomain, TImpl> {
    return new Backend(domain, impl);
}

/**
 * Creates a `backend` function whose procedures all receive one context type.
 *
 * @category rpc
 * @example const backend = contextual<Math>();
 */
export function contextual<TContext>(): ContextualBackend<TContext> {
    return (domain, impl) => backend(domain, impl);
}
