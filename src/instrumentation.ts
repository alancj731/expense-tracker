export async function register() {
  // The positive form matters: it lets the bundler drop the Node-only bootstrap
  // module entirely when it compiles this hook for the edge runtime.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureBootstrapped } = await import("./lib/bootstrap");

    try {
      await ensureBootstrapped();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      console.error(`[bootstrap] startup check failed: ${message}`);
      process.exit(1);
    }
  }
}
