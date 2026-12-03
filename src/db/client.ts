import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Worker bindings + vars/secrets for the current request. */
export async function getEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env;
}

export async function getDb(): Promise<D1Database> {
  return (await getEnv()).DB;
}

export const nowIso = () => new Date().toISOString();

export const bool = (v: unknown): boolean => v === 1 || v === "1" || v === true;
