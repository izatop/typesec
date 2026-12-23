import {describe, expect, it} from "bun:test";

import {
    ApplicationException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    NotImplementedException,
    RateLimitException,
    TimeoutException,
    UnauthenticatedException,
    UnavailableException,
    UpstreamException,
    ValidationException,
} from "@typesec/the";
import z from "zod";

import {DEFAULT_STATUSES, toHeaders, toStatus} from "./errors.mts";

class UserNotFoundException extends NotFoundException {}

describe("toStatus", () => {
    it.each([
        ["ValidationException", new ValidationException(), 400],
        ["ZodError", z.string().safeParse(1).error, 400],
        ["NotFoundException", new NotFoundException(), 404],
        ["UnauthenticatedException", new UnauthenticatedException(), 401],
        ["ForbiddenException", new ForbiddenException(), 403],
        ["ConflictException", new ConflictException(), 409],
        ["RateLimitException", new RateLimitException("", {max: 5, window: "1m"}), 429],
        ["NotImplementedException", new NotImplementedException(), 501],
        ["UpstreamException", new UpstreamException(), 502],
        ["UnavailableException", new UnavailableException(), 503],
        ["TimeoutException", new TimeoutException(), 504],
        ["a subclass", new UserNotFoundException(), 404],
        ["an unknown exception", new ApplicationException(), 500],
        ["a native error", new TypeError(), 500],
        ["a value that is not an error", "NotFoundException", 500],
    ])("converts %s", (_name, cause, status) => {
        expect(toStatus(cause, DEFAULT_STATUSES)).toBe(status);
    });

    it("prefers the class to its base class", () => {
        expect(toStatus(new UserNotFoundException(), {NotFoundException: 404, UserNotFoundException: 410})).toBe(410);
    });

    it("does not use the inherited members of the map", () => {
        const cause = new Error();
        cause.name = "toString";

        expect(toStatus(cause, {})).toBe(500);
    });
});

describe("toHeaders", () => {
    it.each([
        [20_000, "20"],
        [1, "1"],
        [0, "0"],
        [-5_000, "0"],
    ])("converts %d ms to Retry-After", (retryAfter, seconds) => {
        const cause = new RateLimitException("Too many logins", {max: 5, window: "1m", retryAfter});

        expect(toHeaders(cause)).toEqual({"retry-after": seconds});
    });

    it("adds no header without a known delay", () => {
        expect(toHeaders(new RateLimitException("Too many logins", {max: 5, window: "1m"}))).toEqual({});
        expect(toHeaders(new ApplicationException())).toEqual({});
    });
});
