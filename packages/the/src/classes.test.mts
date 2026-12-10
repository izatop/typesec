import {expect, test} from "bun:test";

import {ctor} from "./classes.mts";

test("satisfies preserves a constructor with the required static members", () => {
    class Widget {
        static kind = "widget";
    }

    expect(ctor.satisfies<{kind: string}>()(Widget)).toBe(Widget);
});
