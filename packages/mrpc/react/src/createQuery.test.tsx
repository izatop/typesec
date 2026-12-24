import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock} from "bun:test";

import {client, contract, domain, type ProtocolRequest, type ProtocolResponse} from "@mrpc/rpc";
import {isXEqualToY, isXExtendsOfY} from "@typesec/the/test";
import {Window} from "happy-dom";
import {act, Component, type ReactNode, Suspense} from "react";
import type {Root} from "react-dom/client";
import z from "zod";

import {createQuery, type UseQueryInput} from "./createQuery.mjs";

const contracts = {
    text: {
        count: contract({input: z.string(), output: z.number()}),
        upper: contract({input: z.string(), output: z.string()}),
    },
};

const TextDomain = domain("ReactQueryTest", contracts);

const count = async ({query}: ProtocolRequest): Promise<ProtocolResponse> => {
    const {text} = query as {text: {count: [string]}};

    return {code: 200, data: {text: {count: text.count[0].length}}};
};

const failure: ProtocolResponse = {code: 503, data: null, reason: {message: "Service Unavailable", issues: []}};

class Boundary extends Component<{children: ReactNode}, {message?: string}> {
    public override state: {message?: string} = {};

    public static getDerivedStateFromError(error: Error) {
        return {message: error.message};
    }

    public override render() {
        return this.state.message ?? this.props.children;
    }
}

describe("createQuery", () => {
    const names = ["window", "document", "IS_REACT_ACT_ENVIRONMENT"] as const;
    const previous = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
    const window = new Window();
    let createRoot: typeof import("react-dom/client").createRoot;
    let root: Root;
    let container: HTMLElement;

    beforeAll(async () => {
        Object.assign(globalThis, {window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true});
        ({createRoot} = await import("react-dom/client"));
    });

    beforeEach(() => {
        container = document.createElement("div");
        root = createRoot(container, {onCaughtError: () => {}});
    });

    afterEach(async () => {
        await act(async () => root.unmount());
    });

    afterAll(async () => {
        await window.happyDOM.close();

        for (const [name, descriptor] of previous) {
            Reflect.deleteProperty(globalThis, name);

            if (descriptor) {
                Object.defineProperty(globalThis, name, descriptor);
            }
        }
    });

    const setup = (send: (request: ProtocolRequest) => Promise<ProtocolResponse>) => {
        const query = mock(send);
        const useCount = createQuery(client(TextDomain, {query}), {text: {count: []}});
        const Count = ({value}: {value: string}) => <b>{useCount({text: {count: [value]}}).text.count}</b>;

        const render = (...values: string[]) =>
            act(async () => {
                root.render(
                    <Boundary>
                        <Suspense fallback="loading">
                            {values.map((value, index) => (
                                <Count key={index} value={value} />
                            ))}
                        </Suspense>
                    </Boundary>,
                );
            });

        return {query, useCount, render};
    };

    it("suspends the component and then returns the decoded result", async () => {
        const response = Promise.withResolvers<ProtocolResponse>();
        const {render} = setup(() => response.promise);

        await render("abc");
        expect(container.textContent).toBe("loading");

        await act(async () => response.resolve({code: 200, data: {text: {count: 3}}}));
        expect(container.textContent).toBe("3");
    });

    it("loads the result again if the query changes", async () => {
        const {query, render} = setup(count);

        await render("abc");
        await render("abcde");

        expect(container.textContent).toBe("5");
        expect(query).toHaveBeenCalledTimes(2);
    });

    it("sends the last query again and keeps the result after a failed background query", async () => {
        const {query, useCount, render} = setup(count);
        await render("abc");

        await act(async () => useCount.lazy());
        expect(query).toHaveBeenLastCalledWith({query: {text: {count: ["abc"]}}});
        expect(query).toHaveBeenCalledTimes(2);

        query.mockResolvedValueOnce(failure);
        await act(async () => useCount.lazy());
        expect(container.textContent).toBe("3");
    });

    it("throws the error of a failed query in the component", async () => {
        const {render} = setup(async () => failure);

        await render("abc");

        expect(container.textContent).toBe("Service Unavailable");
    });

    it("shares one result between components with different queries", async () => {
        const {render} = setup(count);

        await render("a", "abcde");

        const [first, second] = [...container.querySelectorAll("b")].map(({textContent}) => textContent);
        expect(first).toBe(second);
    });

    it("accepts only the selected procedures", () => {
        const {useCount} = setup(count);
        type Query = Parameters<typeof useCount>[0];

        expect(isXExtendsOfY<{text: {count: [string]}}, Query>(true)).toBeTrue();
        expect(isXExtendsOfY<{text: {upper: [string]}}, Query>(false)).toBeFalse();
        expect(isXEqualToY<UseQueryInput<typeof TextDomain, {text: {count: []}}>, string>(true)).toBeTrue();
    });

    it("keeps the selected key and input type for a string-indexed group", () => {
        const text: Record<string, typeof contracts.text.count> = {count: contracts.text.count};
        const indexed = domain("IndexedText", {text});
        const useCount = createQuery(client(indexed, {query: count}), {text: {count: []}});
        type Input = {text: {count: [string]}};

        expect(isXEqualToY<UseQueryInput<typeof indexed, {text: {count: []}}>, string>(true)).toBeTrue();
        expect(isXEqualToY<Parameters<typeof useCount>[0], Input>(true)).toBeTrue();
        expect(isXEqualToY<Parameters<typeof useCount.lazy>[0], Input | undefined>(true)).toBeTrue();
        expect(isXEqualToY<Parameters<typeof useCount.update>[0], Input | undefined>(true)).toBeTrue();
        expect(isXEqualToY<ReturnType<typeof useCount>, {text: {count: number}}>(true)).toBeTrue();
    });
});
