import z from "zod";

/**
 * Validates NODE_ENV before the runtime selects a host for production, development, stage or test.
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
