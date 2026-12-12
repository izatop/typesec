import z from "zod";

/**
 * Checks `NODE_ENV` before host selection.
 * Valid values are `production`, `development`, `stage` and `test`.
 *
 * @category runtime
 */
export const NodeEnvSchema = z.literal(["production", "development", "stage", "test"]);

/**
 * An environment name accepted by the runtime host factory.
 *
 * @category runtime
 */
export type NodeEnv = z.infer<typeof NodeEnvSchema>;

/**
 * Reads `NODE_ENV` from the process environment.
 * If the value is absent or invalid, validation fails.
 *
 * @category runtime
 */
export function getNodeEnv(): NodeEnv {
    return NodeEnvSchema.parse(process.env.NODE_ENV);
}
