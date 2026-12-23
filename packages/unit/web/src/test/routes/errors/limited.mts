import {RateLimitException} from "@typesec/the";

import {web} from "../../web.mts";

export default web.pipe((): Response => {
    throw new RateLimitException("Too many requests", {max: 5, window: "1m", retryAfter: 20_000});
});
