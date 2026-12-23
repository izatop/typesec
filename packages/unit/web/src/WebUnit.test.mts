import {describe} from "bun:test";

import {unit} from "@typesec/unit";

import {WebUnit} from "./WebUnit.mts";

describe("test", () => {
    const web = unit(WebUnit, {port: 0});
    web.pipe().pipe(() => 1);
});
