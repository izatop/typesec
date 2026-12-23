import type z from "zod";

import {Transitions} from "./class/Transitions.mjs";
import type {TransitionDefinition, TransitionKey, ValidateTransitionDefinition} from "./interfaces.mjs";

/**
 * Creates a state machine from a schema and state definitions.
 * TypeScript infers the state type from the schema.
 * The machine identifies states and checks transitions without changes to the input.
 *
 * @category state
 * @example transitions(PaymentSchema, {created: {name: "Created", when: {status: "created"}, to: ["paid"]}})
 * @see match
 */
export function transitions<
    TSchema extends z.ZodType<object, any>,
    const TDefinition extends TransitionDefinition<z.output<TSchema>, TransitionKey<TDefinition>>,
>(
    _schema: TSchema,
    definition: TDefinition & ValidateTransitionDefinition<z.output<TSchema>, TDefinition>,
): Transitions<z.output<TSchema>, TDefinition> {
    return new Transitions<z.output<TSchema>, TDefinition>(definition);
}
