import {UnavailableException} from "@typesec/the";

import {rpc} from "../../rpc.mts";

export default rpc.pipe((): Response => {
    throw new UnavailableException();
});
