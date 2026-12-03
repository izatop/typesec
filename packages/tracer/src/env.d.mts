declare module "bun" {
    interface Env {
        TRACE?: string;
        TRACE_TESTS?: string;
        VERBOSE?: string;
    }
}
