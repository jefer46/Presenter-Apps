// Transport perintah/event: IPC Tauri biasa, atau jembatan HTTP lokal untuk
// layar proyektor di tablet (WebView di layar HDMI, tanpa IPC Tauri; lihat
// src-tauri/src/bridge.rs).

import { convertFileSrc as tauriConvertFileSrc, invoke as tauriInvoke, type InvokeArgs } from "@tauri-apps/api/core";
import { listen as tauriListen, type EventCallback, type UnlistenFn } from "@tauri-apps/api/event";

export type { UnlistenFn };

/** Berjalan di dalam webview Tauri (operator, atau jendela proyektor desktop). */
export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Aplikasi tablet (Android): satu layar operator, proyektor di layar HDMI. */
export const isTablet = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

/** Label tampilan bila di luar Tauri: ?window=output pada alamat jembatan. */
export function bridgeWindowLabel(): string {
  return new URLSearchParams(window.location.search).get("window") ?? "output";
}

/** Alamat file media lewat jembatan (asset://, http://asset.localhost → /bridge/asset). */
function bridgeAsset(src: string): string {
  const m = /^(?:asset:\/\/localhost\/|https?:\/\/asset\.localhost\/)(.*)$/.exec(src);
  return m ? `/bridge/asset?path=${m[1]}` : src;
}

/** Mengganti alamat media di dalam data dari operator (status Live, dsb.). */
function rewriteAssets<T>(value: T): T {
  if (typeof value === "string") return bridgeAsset(value) as T;
  if (Array.isArray(value)) return value.map(rewriteAssets) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewriteAssets(v)])) as T;
  }
  return value;
}

export async function invoke<T>(cmd: string, args?: InvokeArgs): Promise<T> {
  if (inTauri) return tauriInvoke<T>(cmd, args);
  const res = await fetch(`/bridge/invoke/${cmd}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(args ?? {}),
  });
  if (!res.ok) throw new Error(await res.text());
  return rewriteAssets((await res.json()) as T);
}

export function convertFileSrc(path: string): string {
  if (inTauri) return tauriConvertFileSrc(path);
  return `/bridge/asset?path=${encodeURIComponent(path)}`;
}

type Handler = (event: { event: string; payload: unknown }) => void;
const handlers = new Map<string, Set<Handler>>();
let polling = false;

/** Satu long-poll untuk semua pendengar; tersambung ulang sendiri bila putus. */
async function poll() {
  if (polling) return;
  polling = true;
  let since = 0;
  for (;;) {
    try {
      const res = await fetch(`/bridge/events?since=${since}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { seq: number; events: { event: string; payload: unknown }[] };
      since = data.seq || since;
      for (const e of data.events) {
        handlers.get(e.event)?.forEach((h) => h({ event: e.event, payload: rewriteAssets(e.payload) }));
      }
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

export async function listen<T>(event: string, handler: EventCallback<T>): Promise<UnlistenFn> {
  if (inTauri) return tauriListen<T>(event, handler);
  const h: Handler = (e) => handler({ event: e.event, id: 0, payload: e.payload as T } as Parameters<EventCallback<T>>[0]);
  if (!handlers.has(event)) handlers.set(event, new Set());
  handlers.get(event)!.add(h);
  void poll();
  return () => handlers.get(event)?.delete(h);
}
