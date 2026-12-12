import {identify} from "@typesec/the";
import {isAsyncDisposable, isDisposable} from "@typesec/the/disposable";

import {tracer} from "../tracer.mjs";

/**
 * Releases a resource.
 * If both disposal methods exist, the function uses `AsyncDisposable`.
 * If neither method exists, it does nothing.
 *
 * @category runtime
 */
export async function dispose(res: unknown): Promise<void> {
    if (isAsyncDisposable(res)) {
        await using dispose = res;
        tracer.log("dispose( <%s> )", identify(dispose));
    } else if (isDisposable(res)) {
        using dispose = res;
        tracer.log("dispose( <%s> ):", identify(dispose));
    }
}
