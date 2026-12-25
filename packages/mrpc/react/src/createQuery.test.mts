import {describe, expect, it} from "bun:test";

import {client, contract, domain, type ProtocolRequest, type ProtocolResponse} from "@mrpc/rpc";
import {isXEqualToY, isXExtendsOfY} from "@typesec/the/test";
import z from "zod";

import {createQuery, type UseQueryInput} from "./createQuery.mjs";

namespace text {
    export const count = contract({input: z.string(), output: z.number()});
    export const upper = contract({input: z.string(), output: z.string()});
}

const TextDomain = domain("ReactQueryTest", {text});

const count = async ({query}: ProtocolRequest): Promise<ProtocolResponse> => {
    const {text} = query as {text: {count: [string]}};

    return {code: 200, data: {text: {count: text.count[0].length}}};
};

describe("createQuery", () => {
    it("accepts only the selected procedures", () => {
        const useCount = createQuery(client(TextDomain, {query: count}), {text: {count: []}});
        type Query = Parameters<typeof useCount>[0];

        expect(isXExtendsOfY<{text: {count: [string]}}, Query>(true)).toBeTrue();
        expect(isXExtendsOfY<{text: {upper: [string]}}, Query>(false)).toBeFalse();
        expect(isXEqualToY<UseQueryInput<typeof TextDomain, {text: {count: []}}>, string>(true)).toBeTrue();
    });

    it("keeps the selected key and input type for a string-indexed group", () => {
        const group: Record<string, typeof text.count> = {count: text.count};
        const indexed = domain("IndexedText", {text: group});
        const useCount = createQuery(client(indexed, {query: count}), {text: {count: []}});
        type Input = {text: {count: [string]}};

        expect(isXEqualToY<UseQueryInput<typeof indexed, {text: {count: []}}>, string>(true)).toBeTrue();
        expect(isXEqualToY<Parameters<typeof useCount>[0], Input>(true)).toBeTrue();
        expect(isXEqualToY<Parameters<typeof useCount.lazy>[0], Input | undefined>(true)).toBeTrue();
        expect(isXEqualToY<Parameters<typeof useCount.update>[0], Input | undefined>(true)).toBeTrue();
        expect(isXEqualToY<ReturnType<typeof useCount>, {text: {count: number}}>(true)).toBeTrue();
    });
});
