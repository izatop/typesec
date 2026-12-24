import {NotFoundException} from "@typesec/the";

import {testBackend} from "../../backend.mts";
import {rpc} from "../../rpc.mts";

export default rpc.serve(testBackend, async ({headers}) => {
    const region = headers.get("x-region") ?? "eu";

    if (region === "unknown") {
        throw new NotFoundException("secret");
    }

    return {region};
});
