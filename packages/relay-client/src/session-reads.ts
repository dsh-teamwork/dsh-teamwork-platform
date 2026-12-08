/** Passive refreshes share a read. A change during that read needs one more snapshot after it. */
export function sessionReads(read: (current: () => boolean) => Promise<void>) {
  let flight: { again: boolean; done: Promise<void> } | null = null;
  return {
    refresh(changed = false): Promise<void> {
      if (flight) {
        if (changed) flight.again = true;
        return flight.done;
      }
      const request = { again: false, done: Promise.resolve() };
      flight = request;
      request.done = (async () => {
        try {
          do {
            request.again = false;
            await read(() => flight === request);
          } while (flight === request && request.again);
        } finally {
          if (flight === request) flight = null;
        }
      })();
      return request.done;
    },
    reset() { flight = null; },
  };
}
