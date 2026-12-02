export abstract class HostAbstract extends AsyncDisposableStack {
    /**
     * Watch lifecycle, signals and other important things
     */
    public abstract watch(): void;

    /**
     * Finalize process and free resources
     */
    public abstract finalize(): Promise<void>;
}
