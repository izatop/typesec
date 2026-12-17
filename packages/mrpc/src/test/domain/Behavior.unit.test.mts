import {describe, expect, test} from "bun:test";

import {contract} from "../../contract.mjs";
import {domain} from "../../domain.mjs";

describe("Domain", () => {
    test("preserves the domain name and contract tree and rejects a Date as a leaf", async () => {
        const N1 = "Test1";
        const R1 = {c1: contract({})};

        expect(domain(N1, R1)).toEqual({name: N1, root: R1});

        const N2 = "Test2";
        const R2 = {c1: new Date()};

        expect(() => domain(N2, R2)).toThrowError();
    });
});
