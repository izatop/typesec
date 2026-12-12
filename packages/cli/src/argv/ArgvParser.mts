import type {Expand, Rec} from "@typesec/the";

import {ArgvOption} from "./ArgvOption.mjs";
import type {OptionPattern, ParseOptions} from "./interfaces.mjs";

/**
 * Parses command line arguments into a typed record.
 * Each call to `option` or `require` returns a new parser.
 * TypeScript tracks the keys and the required options.
 *
 * @category cli
 * @example new ArgvParser({}).option("-f, --foo <foo>").parse(["-f", "value"]) // {foo: "value"}
 */
export class ArgvParser<O extends Rec<string, ArgvOption<string, boolean>>> {
    readonly #options: O;

    readonly #defaultArgv: string[];

    constructor(options: O, argv?: string[]) {
        this.#options = options;
        this.#defaultArgv = argv ?? process.argv;
    }

    /**
     * Adds a required option of type `string`.
     *
     * @category cli
     */
    public require<T extends string>(pattern: OptionPattern<T>): ArgvParser<O & Rec<T, ArgvOption<T, true>>> {
        return this.option(pattern, true);
    }

    /**
     * Adds an option.
     * An optional value has type `string | undefined`.
     *
     * @category cli
     */
    public option<T extends string>(pattern: OptionPattern<T>): ArgvParser<O & Rec<T, ArgvOption<T, false>>>;
    public option<T extends string>(
        pattern: OptionPattern<T>,
        required: false,
    ): ArgvParser<O & Rec<T, ArgvOption<T, false>>>;
    public option<T extends string, R extends boolean>(
        pattern: OptionPattern<T>,
        required: R,
    ): ArgvParser<O & Rec<T, ArgvOption<T, R>>>;
    public option<T extends string>(
        pattern: OptionPattern<T>,
        required = false,
    ): ArgvParser<O & Rec<T, ArgvOption<T, boolean>>> {
        const option = ArgvOption.from(pattern, required);

        return new ArgvParser({
            ...this.#options,
            [option.name]: option,
        });
    }

    /**
     * Returns a record of the option values.
     * If a required option is absent, the parser throws an exception.
     *
     * @category cli
     */
    public parse(argv?: string[]): Expand<ParseOptions<O>> {
        argv = argv ?? this.#defaultArgv;
        const args = argv.slice();
        const result: Rec<string, string | undefined> = {};
        const options = Object.values(this.#options);

        while (args.length > 0) {
            const arg = args.shift();
            const matched = options.find((option) => option.match(arg));
            if (matched) {
                result[matched.name] = args.shift();
            }
        }

        for (const option of options) {
            option.validate(result[option.name]);
        }

        return result as Expand<ParseOptions<O>>;
    }
}
