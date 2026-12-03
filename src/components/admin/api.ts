"use client";

/** fetch wrapper for /api/admin/*. Throws Error(message) on failure; reloads to the login screen if the session expired. */
export async function adminFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    cache: "no-store",
    headers: isForm ? init.headers : { "Content-Type": "application/json", ...init.headers },
  });
  let body: { error?: string } & Record<string, unknown> = {};
  try {
    body = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    // Generic 404 = session expired / not authenticated (the guard hides the API).
    if (res.status === 404 && body.error === "Not found") {
      window.location.reload();
    }
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return body as T;
}

export const jsonBody = (data: unknown) => JSON.stringify(data);
