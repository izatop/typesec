import type {Optional, Rec} from "@typesec/the";
import type z from "zod";

import type {EnvironmentMap} from "./bundled/interfaces.mjs";
import {type ShutdownTimeout, UnitEnvSchema} from "./schema.mts";

/**
 * The constructor arguments of a unit class.
 * If the class sets its own `TEnv`, the schema is required. Otherwise the base class supplies the schema for `TDefault`.
 *
 * @category unit
 */
export type UnitConstructorArgs<T extends Rec, TEnv = Bun.Env, TDefault = Bun.Env> = TDefault extends TEnv
    ? [meta: T, envSchema?: z.ZodType<TEnv>]
    : [meta: T, envSchema: z.ZodType<TEnv>];

/**
 * Settings available to every unit, including units with their own meta type.
 * `resolveEnv` applies the optional environment overrides before the schema of the unit checks them.
 *
 * @category unit
 * @see EnvironmentMap
 */
export type UnitMeta = {
    environment?: EnvironmentMap;
};

/**
 * The variables that each environment schema must keep for the CLI.
 *
 * @category unit
 */
export type UnitEnv = {SHUTDOWN_TIMEOUT?: Optional<ShutdownTimeout>};

/**
 * Stores the meta of a unit and resolves its environment.
 * Extend this class to define a kind of unit.
 *
 * @category unit
 * @see unit
 */
export abstract class UnitAbstract<
    U extends Rec,
    T extends U & UnitMeta = U & UnitMeta,
    TEnv extends UnitEnv = Bun.Env,
> {
    readonly #envSchema: z.ZodType<TEnv>;

    readonly #meta: T;

    /**
     * Stores the meta and the schema that `resolveEnv` applies.
     * To declare variables, pass an extension of `UnitEnvSchema` through `super(meta, schema)`.
     *
     * @category unit
     */
    constructor(...args: UnitConstructorArgs<T, TEnv>) {
        const [meta, envSchema = UnitEnvSchema] = args;
        this.#meta = meta;
        this.#envSchema = envSchema as z.ZodType<TEnv>;
    }

    /**
     * Returns the meta that the unit received at creation.
     *
     * @category unit
     */
    public get meta(): T {
        return this.#meta;
    }

    /**
     * Applies `meta.environment` to a copy of the process environment, then `overrides`, then the schema of the unit.
     * Each resolver receives the original environment, so the order of the entries has no effect.
     * If a value is invalid, the method throws a `ZodError`. The process environment stays unchanged.
     *
     * @category unit
     * @example worker.resolveEnv({SHUTDOWN_TIMEOUT: "50s"})
     */
    public resolveEnv(overrides: Rec<string, Optional<string>> = {}): TEnv {
        const source = Object.freeze({...Bun.env});
        const env: Rec<string, Optional<string>> = {...source};

        for (const [key, resolver] of Object.entries(this.meta.environment ?? {})) {
            const value = typeof resolver === "function" ? resolver(source[key], source) : resolver;

            if (value == null) {
                delete env[key];
            } else {
                env[key] = value;
            }
        }

        for (const [key, value] of Object.entries(overrides)) {
            if (value !== undefined) {
                env[key] = value;
            }
        }

        return this.#envSchema.parse(env);
    }
}
