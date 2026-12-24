import type {ProtocolErrorIssue, ProtocolErrorReason} from "../interfaces.mjs";

/**
 * Reports a failure from the response to a query, with its code and validation issues.
 * `Client.query` throws this error.
 *
 * @category rpc
 */
export class ClientError extends Error {
    readonly #code: number;
    readonly #reason: ProtocolErrorReason;

    constructor(code: number, reason: ProtocolErrorReason) {
        super(reason.message);

        this.#code = code;
        this.#reason = reason;
    }

    /**
     * Returns the status code of the failure.
     * The protocol supplies the code. It can differ from the HTTP status.
     *
     * @category rpc
     */
    public get code(): number {
        return this.#code;
    }

    /**
     * Returns the validation issues of the failure, or an empty array if there are none.
     *
     * @category rpc
     */
    public get issues(): ProtocolErrorIssue[] {
        return this.#reason.issues;
    }
}
