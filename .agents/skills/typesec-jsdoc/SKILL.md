---
name: typesec-jsdoc
description: Write, revise, or audit JSDoc for symbols indexed by typesec api. Use for searchable descriptions, categories, and practical @example snippets in TypeSec and projects that use it.
---

# TypeSec JSDoc

Apply the [public API rules](../../rules/public-api.md). Follow the project language convention. TypeSec itself uses English.
Help an agent find a symbol with `api search`, choose it over related symbols, and use it from
`api show` without opening the implementation.

## Find the contract

Run commands from the project root. In the commands below, replace `api` with the appropriate
command prefix. Adjust the submodule path if necessary.

| Target                           | Command prefix                                                                |
| -------------------------------- | ----------------------------------------------------------------------------- |
| TypeSec checkout                 | `bun packages/bootstrap/bin/typesec api`                                      |
| Consuming project                | `bun vendor/typesec/packages/bootstrap/bin/typesec api`                       |
| TypeSec from a consuming project | `bun vendor/typesec/packages/bootstrap/bin/typesec api --root vendor/typesec` |

Use `api packages`, then inspect the requested scope
with `api search --package the --json` and `api show ttl.parse --json`. Substitute the actual
package and qualified name. Match the package, source file, and symbol ID if several results match.

Read the declaration, overloads, implementation, tests, and relevant call sites. Check which
declaration supplies the indexed comment. A namespace member can inherit its function's JSDoc.
Check other uses before editing a shared comment. An `import` of `null` means the index found
no public entry point. Never invent an import.

For an audit, report gaps without editing. For a documentation change, edit only the requested
JSDoc. Flag conflicting evidence instead of promising behavior the code does not establish.

## Write for search and selection

- Put one complete sentence on the first physical line, at most 96 characters excluding the
  JSDoc prefix. Search shows only this line. Use words a caller would search for.
- Lead with the observable action for a function or method. For a type or constant, explain
  what the value represents. For a class, explain what an instance manages.
- Add only facts that affect use. These can include units, defaults, mutation, ordering,
  failure conditions, or the difference between a synchronous throw and a rejected promise.
  Explain how to choose between similar calls. Omit details already clear from the signature.
- Follow the [shared TypeSec writing style](../typesec-documentation/SKILL.md#write-for-the-reader).

“Parses the input.” repeats the name of `ttl.parse` and omits the unit. “Converts a TTL
expression to milliseconds.” gives the caller a search term and a result.
“Checks for an empty value.” could include zero or an empty string. “Checks if the value
is `null` or `undefined`.” states the exact test for `isNullish`.

## Format the block

Leave a blank ` *` line before tags. The first tag ends the indexed description, even if
the index ignores that tag. Keep essential behavior above all tags. Preserve useful existing
tags such as `@throws`, but do not rely on them to appear in the index.

- Add `@category <slug>`. Reuse the category of related symbols with the same purpose.
- Add `@example` when a call, result, or sequence clarifies a choice. Skip examples that
  only repeat the signature. Use a single line or a block of plain TypeScript without fences.
  Use public names, concrete inputs, and verified results. Include setup when needed.
  The index combines repeated example tags into one snippet.
- Use `@see` for a related symbol that helps the caller choose. Preserve deprecations.
  Add `@deprecated` only for a confirmed deprecation. Give the reason and replacement if known.

### Namespace member and type

```ts
// ttl.parse
/**
 * Converts a TTL expression to milliseconds.
 * If the input is a number, the function returns it unchanged.
 *
 * @category time
 * @example
 * ttl.parse("2h") // 7200000
 * ttl.parse(500)  // 500
 */

// TTLValue
/**
 * A TTL expression or a number of milliseconds.
 *
 * @category time
 */
```

### Function and constant

```ts
// isNullish
/**
 * Checks if the value is `null` or `undefined`.
 *
 * @category guard
 */

// dateUtils
/**
 * Former name of `date`.
 *
 * @category date
 * @deprecated Use `date`.
 */
```

### Class and method

```ts
// Ref
/**
 * Caches the result of a synchronous or asynchronous factory on first use.
 * Concurrent callers share the pending promise.
 *
 * @category lib
 */

// Ref.ensure
/**
 * Starts the factory on first use and reuses the cached result on later calls.
 * If the cache contains an error, this method throws it synchronously.
 *
 * @category lib
 * @example
 * let calls = 0
 * const ref = new Ref(() => ++calls)
 * ref.ensure() // 1
 * ref.ensure() // 1
 * @see Ref.update
 */
```

## Verify the indexed result

Run these checks before and after edits with the selected CLI and the actual scope.

```sh
api search --package the --undocumented --json
api search --package the --json | jq -r '.[] | select((.category // "") == "") | .id'
api search milliseconds --package the
api show ttl.parse
api show ttl.parse --json
```

Check that each target still appears. The undocumented filter checks only descriptions.
Compare missing categories separately. Search by a caller's term and read the first line for
truncation. Check the full description, category, example layout, links, and deprecation in
the matching result. Verify snippets against the indexed import and tests. Run safe examples
when practical. Report any checks you could not complete and distinguish pre-existing gaps.

For packages with a generated README, run `api docs --package the` after a JSDoc change.
Use the actual package name. Verify the result with `api docs --package the --check`.
