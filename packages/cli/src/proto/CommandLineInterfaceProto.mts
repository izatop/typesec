import path from "node:path";

import {dispose} from "@typesec/core";
import type {Rec, StringKeyOf} from "@typesec/the";
import {assert} from "@typesec/the/assert";
import {wrap} from "@typesec/tracer";
import {getHandle, type MainArgs, ProtoAbstract} from "@typesec/unit";
import {FileSystemRouter, type MatchedRoute} from "bun";
import {crush} from "radash";

import {type ArgvOption, ArgvParser, type OptionPattern} from "../index.mjs";

/**
 * The command line arguments and the route that matches them.
 *
 * @category cli
 */
export type CLIInput = {
    request: string[];
    route: MatchedRoute;
};

/**
 * Selects a command from the directory structure under `app`.
 * The default export of the command module handles the request.
 * The protocol also supports option parsing and table output.
 *
 * @category cli
 * @category protocol
 */
export class CommandLineInterfaceProto extends ProtoAbstract<CLIInput> {
    readonly #argv = new ArgvParser({});

    /**
     * Checks that the command returns no value.
     * A return value causes a protocol error.
     *
     * @category protocol
     */
    public static validate(value: unknown): value is void {
        return typeof value === "undefined";
    }

    /**
     * The process arguments, without the interpreter path.
     *
     * @category protocol
     */
    public get argv(): string[] {
        return process.argv.slice(1);
    }

    /**
     * Starts an option parser for this command.
     *
     * @category protocol
     */
    public option<T extends string>(pattern: OptionPattern<T>): ArgvParser<Rec<T, ArgvOption<T, false>>>;
    public option<T extends string>(
        pattern: OptionPattern<T>,
        required: false,
    ): ArgvParser<Rec<T, ArgvOption<T, false>>>;
    public option<T extends string, R extends boolean>(
        pattern: OptionPattern<T>,
        required: R,
    ): ArgvParser<Rec<T, ArgvOption<T, R>>>;
    public option<T extends string>(
        pattern: OptionPattern<T>,
        required = false,
    ): ArgvParser<Rec<T, ArgvOption<T, boolean>>> {
        return this.#argv.option(pattern, required);
    }

    /**
     * Routes the given arguments to a command and runs it.
     *
     * @category protocol
     */
    public static async runWith(args: MainArgs, argv: string[]): Promise<void> {
        const logger = wrap("cli");
        logger.log("run( <%s> )", args.path);
        const router = new FileSystemRouter({
            dir: path.resolve(args.path),
            style: "nextjs",
            fileExtensions: [".mjs", ".mts"],
        });

        const [p = "/"] = argv;
        const route = router.match(p);
        logger.log("match( <%s> ): %s", p, route?.src ?? null);
        assert(route, `Route "${p}" not found`);

        logger.log("import( <%s> )", route.src);
        const module = await import(route.filePath);
        const handle = getHandle(this, module);
        const res = await args.ready?.();

        logger.info("run( <%s> ): %s", route.pathname, handle.meta.name);
        await handle({request: process.argv, route});
        logger.info("finish( <%s> )", route.src);

        await dispose(res);
    }

    /**
     * Routes `process.argv` to a command and runs it.
     *
     * @category protocol
     */
    public static async run(args: MainArgs): Promise<void> {
        return this.runWith(args, process.argv.slice(2));
    }

    /**
     * Prints rows as a table, one row per record.
     *
     * @category protocol
     * @example proto.table("Users", users, ["id", "email"])
     */
    public table<T extends Rec>(name: string, table: T[], pick?: StringKeyOf<T>[]) {
        process.stdout.write(
            name +
                "\n" +
                Bun.inspect.table(
                    table.map((t) => crush(t)),
                    pick,
                    {colors: true},
                ) +
                "\n",
        );
    }

    /**
     * Prints each record as a list of keys and values.
     * Use this format for wide records.
     *
     * @category protocol
     */
    public verticalTable<T extends Rec, K extends keyof T>(name: string, data: T[], id?: K) {
        const table = [];
        for (const row of data) {
            if (table.length > 0) {
                table.push({key: "--"});
            }

            if (id) table.push({key: "row", value: row[id]});

            table.push(
                ...Object.entries(crush(row))
                    .filter(([key]) => key !== id)
                    .map(([key, value]) => ({key, value})),
            );
        }

        process.stdout.write(name + "\n" + Bun.inspect.table(table, {colors: true}) + "\n");
    }
}
