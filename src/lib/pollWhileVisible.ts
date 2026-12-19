/** Schedule the next read after the previous one settles; wake on returning to the tab. */
export function pollWhileVisible(
  read: (signal: AbortSignal) => Promise<void>,
  intervalMs: number,
  onError: (error: Error) => void,
  initialDelayMs = 0,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  let pending = false;
  const schedule = (delay: number) => {
    clearTimeout(timer);
    if (!document.hidden && !pending && !controller.signal.aborted)
      timer = setTimeout(run, delay);
  };
  async function run() {
    if (document.hidden || controller.signal.aborted) return;
    pending = true;
    try {
      await read(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted && error instanceof Error) onError(error);
    } finally {
      pending = false;
      schedule(intervalMs);
    }
  }
  const visibility = () => schedule(0);
  document.addEventListener("visibilitychange", visibility);
  schedule(initialDelayMs);
  return () => {
    controller.abort();
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", visibility);
  };
}
