import {UnitAbstract} from "../UnitAbstract.mts";

export type TestMetadata = {
    payload: number;
};

export class TestUnit extends UnitAbstract<TestMetadata> {}
