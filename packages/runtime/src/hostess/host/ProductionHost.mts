import {ShutdownException, TimeoutException} from "@typesec/the";
import {ReadonlyRef} from "@typesec/the/classes";
import {ttl} from "@typesec/the/ttl";

import {ExitSignals} from "../../const.mts";
import {logger} from "../../logger.mts";
import {HostAbstract, type HostOptions} from "../HostAbstract.mts";

/**
 * Handles process shutdown signals and disposes the shared runtime in production.
 * After a signal, the process has 60 seconds or `shutdownTimeout` to end. After the release, it has five seconds.
 * If the process exceeds the first limit, the host ends it with code 1.
 * If a timer, connection or server keeps the process alive after the release, the host ends it with code 2.
 *
 * @category runtime
 */
export class ProductionHost extends HostAbstract {
    protected readonly shutdownTimeout = 60_000;
    protected readonly exitTimeout = 5_000;
    protected readonly signalReceived = new ReadonlyRef<boolean>();

    /**
     * Installs handlers for `SIGINT` and `SIGTERM` that abort the runtime with a `ShutdownException`.
     * The first signal removes the handlers, so a second signal ends the process immediately.
     * Runtime cleanup also removes the handlers.
     *
     * @category runtime
     */
    public override watch({shutdownTimeout = this.shutdownTimeout}: HostOptions = {}): void {
        const timeout = ttl.parse(shutdownTimeout);
        const disposable = new DisposableStack();
        const onShutdown = (signal: NodeJS.Signals) => {
            logger.info("Signal received %s", signal);
            if (!disposable.disposed) {
                disposable.dispose();
                this.signalReceived.assign(true);
                this.createDeadlineTimeout({
                    label: "Shutdown timeout exceeded",
                    timeout,
                    code: 1,
                });

                this.runtime.abort(new ShutdownException(signal));
            }
        };

        for (const signal of ExitSignals) {
            process.on(signal, onShutdown);
            disposable.defer(() => void process.removeListener(signal, onShutdown));
        }

        this.runtime.defer(() => disposable.dispose());
    }

    /**
     * Disposes the shared runtime and waits for its registered cleanup callbacks.
     * Then the method starts the five-second limit for the end of the process. After the limit, the exit code is 2.
     * If the runtime is already disposed, the method does nothing.
     *
     * @category runtime
     */
    public override async release(): Promise<void> {
        if (this.runtime.disposed) {
            return;
        }

        await this.runtime.disposeAsync();

        this.createDeadlineTimeout({
            label: "Exit timeout exceeded",
            timeout: this.exitTimeout,
            code: 2,
        });
    }

    protected override terminate(code: number): void {
        process.exit(code);
    }

    protected createDeadlineTimeout({label, timeout, code}: {label: string; timeout: number; code: number}): void {
        const termination = () => {
            logger.error(new TimeoutException(label));
            this.terminate(code);
        };

        const id = setTimeout(termination, timeout);
        id.unref();

        this.defer(() => clearTimeout(id));
    }
}
