import z from "zod";

export const NodeEnvSchema = z.literal(["production", "development", "stage", "test"]);

export type NodeEnv = z.infer<typeof NodeEnvSchema>;
