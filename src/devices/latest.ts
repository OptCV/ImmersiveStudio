// Only the newest pending sample survives backpressure. Closing cancels
// delayed work and prevents late completions reaching the next session.
export function latest<T, R>(
  send: (item: T, signal: AbortSignal) => Promise<R>,
  receive: (item: T, result: R) => void,
  failed: () => void,
  delay: (item: T) => number = () => 0,
) {
  const abort = new AbortController();
  let busy = false;
  let pending: T | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function schedule() {
    if (pending === undefined || busy || timer || abort.signal.aborted) return;
    const wait = delay(pending);
    if (wait) timer = setTimeout(dispatch, wait);
    else void dispatch();
  }
  async function dispatch() {
    timer = undefined;
    if (pending === undefined || abort.signal.aborted) return;
    const item = pending;
    pending = undefined;
    busy = true;
    try {
      const result = await send(item, abort.signal);
      if (!abort.signal.aborted) receive(item, result);
    } catch {
      if (!abort.signal.aborted) failed();
    } finally {
      busy = false;
      schedule();
    }
  }
  return {
    submit(item: T) {
      if (abort.signal.aborted) return;
      pending = item;
      schedule();
    },
    stop() {
      clearTimeout(timer);
      pending = undefined;
      abort.abort();
    },
  };
}
