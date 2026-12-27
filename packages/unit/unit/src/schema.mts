import {ttl} from "@typesec/the/ttl";
import z from "zod";

/** `setTimeout` runs the callback immediately if the delay is longer. */
const MAX_DELAY = 2 ** 31 - 1;

/**
 * Checks a time such as `500ms`, `50s`, `5m` or `1h`.
 * The number is a positive integer. The longest time is about 24 days.
 *
 * @category unit
 * @example ShutdownTimeoutSchema.parse("50s") // "50s"
 */
export const ShutdownTimeoutSchema = z
    .templateLiteral([z.int(), z.literal(["ms", "s", "m", "h"])], {
        error: "Invalid SHUTDOWN_TIMEOUT. Expected a time such as 500ms, 50s, 5m or 1h.",
    })
    .refine((value) => parseInt(value, 10) > 0 && ttl.parse(value) <= MAX_DELAY, {
        error: "SHUTDOWN_TIMEOUT must be positive and not longer than 24 days",
    });

/**
 * A time from the exit signal to the end of the process.
 *
 * @category unit
 * @see ShutdownTimeoutSchema
 */
export type ShutdownTimeout = z.output<typeof ShutdownTimeoutSchema>;

/**
 * Checks the environment of a unit. Variables without a declaration pass through unchanged.
 * Extend this schema to declare the variables of your unit and their default values.
 *
 * @category unit
 * @example
 * const WorkerEnvSchema = UnitEnvSchema.extend({
 *     SHUTDOWN_TIMEOUT: ShutdownTimeoutSchema.default("5m"),
 *     CONCURRENCY: z.coerce.number().int().positive().default(4),
 * })
 * @see UnitAbstract.resolveEnv
 */
export const UnitEnvSchema = z
    .object({SHUTDOWN_TIMEOUT: ShutdownTimeoutSchema.optional()})
    .catchall(z.string().optional());
