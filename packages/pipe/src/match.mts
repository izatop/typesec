import type {Fn} from "@typesec/the/type";

import type {Transitions} from "./class/Transitions.mjs";
import type {MapMatchHandlers, MapState, Step} from "./interfaces.mjs";

/**
 * Selects the handler for the current state.
 * Supply a handler for each state.
 * Only the selected handler runs.
 * It receives the value for that state and the pipeline context.
 *
 * @category state
 * @example match(payments, {created: (payment, ctx) => ctx.provider.start(payment), paid: settle})
 * @see transitions
 */
export function match<const TMap extends Transitions<object, any>, const TOutput, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, TOutput, TContext>,
): Step<MapState<TMap>, TOutput, TContext>;
export function match<const TMap extends Transitions<object, any>, const TOutput, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, Promise<TOutput>, TContext>,
): Step<MapState<TMap>, Promise<TOutput>, TContext>;
export function match<const TMap extends Transitions<object, any>, const TSync, const TAsync, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, TSync | Promise<TAsync>, TContext>,
): Step<MapState<TMap>, TSync | Promise<TAsync>, TContext>;
export function match<const TMap extends Transitions<object, any>, const TSync, const TAsync, TContext = void>(
    map: TMap,
    handlers: MapMatchHandlers<TMap, TSync | PromiseLike<TAsync>, TContext>,
): Step<MapState<TMap>, TSync | PromiseLike<TAsync>, TContext>;
export function match(
    map: Transitions<any, any>,
    handlers: Record<string, Fn<[state: any, context: any], any>>,
): Fn<[state: any, context: any], any> {
    return (state, context) => handlers[map.resolve(state)]!(state as never, context);
}
