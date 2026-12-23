import {fnify} from "@typesec/the/fn";
import type {Fn} from "@typesec/the/type";

import {ParsedPipeline, Pipeline} from "./class/Pipeline.mjs";
import type {ContextSource, ContextualPipeline} from "./interfaces.mjs";
import {parserStep} from "./interfaces.mjs";

/**
 * Supplies a context as the second argument of each pipeline step.
 * Use a fixed value for shared dependencies such as a service or a clock.
 * For a separate context per request, supply a factory.
 * The pipeline calls the factory once for each `run` or `parse`.
 *
 * To declare the output, supply both type arguments or pass a schema as the second argument, as in `pipeline`.
 *
 * Call the result directly or use its `pipe` method.
 * All steps in one run share the context.
 * This includes callbacks in `match`, `transform`, `refine` and `issue`.
 *
 * @category pipeline
 * @example const withStore = context(() => store.snapshot());
 * @example withStore(schema(Command)).pipe((command, store) => store.load(command.id))
 */
export function context<TContext>(source: ContextSource<TContext>): ContextualPipeline<TContext> {
    const factory = fnify(source) as Fn<[], unknown>;
    const create = (
        step: Fn<[input: any, context: any], any> = (value) => value,
        output?: Fn<[input: any, context: any], any>,
    ) => (parserStep in step ? new ParsedPipeline(step, factory, output) : new Pipeline(step, factory, output));

    return Object.assign(create, {pipe: create}) as unknown as ContextualPipeline<TContext>;
}
