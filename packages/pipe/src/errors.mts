/**
 * An error that indicates a failed pattern or predicate check in `refine`.
 *
 * @category pipeline
 */
export class RefinementError extends Error {
    /**
     * The error name that identifies a failed refinement.
     *
     * @category pipeline
     */
    public override readonly name = "RefinementError";
}

/**
 * A code that identifies the cause of a transition failure.
 *
 * @category state
 */
export type TransitionErrorCode =
    | "INVALID_DEFINITION"
    | "STATE_NOT_FOUND"
    | "STATE_AMBIGUOUS"
    | "TRANSITION_NOT_ALLOWED";

/**
 * An error for an invalid state or transition.
 * The cause can be an invalid definition, an unknown or ambiguous state, or a transition that the graph forbids.
 *
 * @category state
 */
export class TransitionError extends Error {
    /**
     * The error name that identifies a transition failure.
     *
     * @category state
     */
    public override readonly name = "TransitionError";

    constructor(
        /**
         * The code that identifies the cause of the transition failure.
         *
         * @category state
         */
        public readonly code: TransitionErrorCode,
        message: string,
        options?: ErrorOptions,
    ) {
        super(message, options);
    }
}
