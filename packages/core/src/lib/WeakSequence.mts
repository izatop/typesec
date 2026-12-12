/**
 * A counter for each key.
 * The runtime uses the counter to give each controller a different identifier.
 *
 * @category runtime
 */
export class WeakSequence {
    #sequence: number = 0;

    static readonly #map = new WeakMap<WeakKey, WeakSequence>();

    static readonly #factory = () => new WeakSequence();

    private constructor() {}

    /**
     * Returns the next number for the specified key.
     *
     * @category runtime
     */
    public static increment(ref: WeakKey): number {
        return this.#map.getOrInsertComputed(ref, this.#factory).increment();
    }

    /** Next number in this sequence. */
    public increment(): number {
        return this.#sequence++;
    }
}
