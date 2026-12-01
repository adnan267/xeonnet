/** Server-side reads of public API data (page titles, sitemap, structured data). Never throws. */
const API_URL = (process.env.API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://xeonnet.site").replace(/\/$/, "");

export async function publicGet<T>(path: string, revalidate = 600): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}/api/${path}`, { next: { revalidate }, headers: { Accept: "application/json" }, signal: AbortSignal.timeout(4000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
