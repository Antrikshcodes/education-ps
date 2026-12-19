// All same-origin JSON actions have a deadline. A timeout is ambiguous for
// writes, so the client never automatically repeats a mutation or a paid call.
export async function requestJSON<T>(
  path: string,
  body?: unknown,
  options: { method?: "POST" | "PATCH"; signal?: AbortSignal; timeout?: number } = {},
): Promise<T> {
  const timeout = AbortSignal.timeout(options.timeout ?? 30000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let response: Response;
  let value: unknown;
  try {
    response = await fetch(path, {
      cache: "no-store",
      signal,
      ...(body === undefined
        ? {}
        : {
            method: options.method ?? "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
    value = await response.json().catch(() => null);
  } catch {
    if (options.signal?.aborted) throw options.signal.reason;
    throw new Error(
      timeout.aborted
        ? "The request timed out. Refresh to check progress before retrying."
        : "Connection interrupted. Check your network and refresh before retrying.",
    );
  }
  if (response.status === 401) throw new Error("Your session expired. Sign in again to continue.");
  if (!response.ok || value === null) {
    if (
      value &&
      typeof value === "object" &&
      "error" in value &&
      typeof value.error === "string" &&
      value.error.length < 300
    )
      throw new Error(value.error);
    throw new Error("Couldn’t confirm this request. Refresh before trying again.");
  }
  return value as T;
}
