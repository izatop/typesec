import "bun";

declare module "bun" {
    interface Env {
        /** TCP port, host:port or Unix socket path for WebUnit. */
        LISTEN?: string;
    }
}
