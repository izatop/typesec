/**
 * An error that indicates a pending service.
 * The caller can use `await` on the error.
 * This lets `locator` wait for the service and repeat the call to `sync`.
 *
 * @category service
 */
export abstract class PendingError<T> implements PromiseLike<T> {
    /* oxlint-disable unicorn/no-thenable expected behavior */
    abstract then<TResult1 = T, TResult2 = never>(
        onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null | undefined,
        onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null | undefined,
    ): PromiseLike<TResult1 | TResult2>;
}
