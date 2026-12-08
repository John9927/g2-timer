export async function withBridgeDeadline<T>(request: Promise<T>, timeoutMs = 2500): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Even Hub bridge timed out')), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
