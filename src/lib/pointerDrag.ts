// Seret-dan-lepas di dalam aplikasi dengan pointer events. Drag & drop HTML5
// tidak dipakai karena di Windows (WebView2) ia bentrok dengan penanganan file
// drop Tauri. Sumber memanggil beginDrag() saat pointerdown; target mendaftar
// lewat registerDropTarget(). Gerakan di bawah 5 px tetap dianggap klik.

import { useSyncExternalStore } from "react";

export type DragPayload =
  | { kind: "item"; index: number; title: string }
  | { kind: "song"; id: number; title: string; code: string | null }
  /** Bagian lagu di editor urutan; `from` = posisi di urutan, null = dari daftar bagian. */
  | { kind: "section"; key: string; from: number | null; title: string };

export interface DragState {
  payload: DragPayload;
  x: number;
  y: number;
}

export interface DropTarget {
  accepts: (payload: DragPayload) => boolean;
  onDrop?: (payload: DragPayload, x: number, y: number) => void;
  /** Dipanggil sekali setelah pointer diam di atas target selama `hoverDelay` ms (mis. pindah tab). */
  onHover?: (payload: DragPayload) => void;
  hoverDelay?: number;
}

const THRESHOLD = 5;
const targets = new Map<HTMLElement, DropTarget>();
const listeners = new Set<() => void>();
let state: DragState | null = null;

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Status seret saat ini (null bila tidak ada yang diseret); komponen dirender ulang saat berubah. */
export function useDragState(): DragState | null {
  return useSyncExternalStore(subscribe, () => state);
}

export function registerDropTarget(el: HTMLElement, target: DropTarget): () => void {
  targets.set(el, target);
  return () => {
    if (targets.get(el) === target) targets.delete(el);
  };
}

/** Target terdalam di bawah pointer yang menerima muatan ini. */
function targetAt(x: number, y: number, payload: DragPayload): [HTMLElement, DropTarget] | null {
  let el = document.elementFromPoint(x, y) as HTMLElement | null;
  while (el) {
    const target = targets.get(el);
    if (target && target.accepts(payload)) return [el, target];
    el = el.parentElement;
  }
  return null;
}

/** Apakah titik (x, y) berada di dalam elemen ini (untuk penanda posisi jatuh). */
export function isOver(el: HTMLElement | null, s: DragState | null): boolean {
  if (!el || !s) return false;
  const r = el.getBoundingClientRect();
  return s.x >= r.left && s.x <= r.right && s.y >= r.top && s.y <= r.bottom;
}

/** Jarak dari tepi atas/bawah area gulir (px) yang memicu gulir otomatis saat menyeret. */
const EDGE = 56;
/** Kecepatan gulir terbesar (px per 16 ms), tepat di tepi. */
const MAX_SPEED = 22;

function scrollableAt(x: number, y: number): HTMLElement | null {
  let el = document.elementFromPoint(x, y) as HTMLElement | null;
  while (el && el !== document.body) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
    el = el.parentElement;
  }
  return null;
}

/**
 * Kecepatan gulir otomatis untuk pointer di (x, y): negatif = ke atas.
 * Bagian yang membeku di atas (elemen [data-sticky]) tidak dihitung sebagai area daftar.
 */
function edgeSpeed(el: HTMLElement, y: number): number {
  const r = el.getBoundingClientRect();
  let top = r.top;
  for (const s of el.querySelectorAll<HTMLElement>("[data-sticky]")) {
    const sr = s.getBoundingClientRect();
    if (sr.height > 0 && sr.top <= top + 4) top = Math.max(top, sr.bottom);
  }
  if (y < top + EDGE && el.scrollTop > 0) return -MAX_SPEED * Math.min(1, (top + EDGE - y) / EDGE);
  if (y > r.bottom - EDGE && el.scrollTop + el.clientHeight < el.scrollHeight)
    return MAX_SPEED * Math.min(1, (y - (r.bottom - EDGE)) / EDGE);
  return 0;
}

export function beginDrag(e: React.PointerEvent, payload: DragPayload) {
  if (e.button !== 0 || state) return;
  const startX = e.clientX;
  const startY = e.clientY;
  let active = false;
  let ghost: HTMLDivElement | null = null;
  let hoverEl: HTMLElement | null = null;
  let hoverTimer = 0;
  // Gulir otomatis: berjalan tiap 16 ms selama pointer di dekat tepi daftar, walau pointer diam.
  // Timer, bukan requestAnimationFrame: di WebKitGTK rAF bisa berhenti saat hanya isi gulir yang berubah.
  let scrollFrame = 0;
  let lastX = startX;
  let lastY = startY;
  // Daftar terakhir di bawah pointer: tetap digulir walau pointer keluar melewati tepinya.
  let scroller: HTMLElement | null = null;
  const autoScroll = () => {
    scrollFrame = 0;
    if (!active) return;
    scroller = scrollableAt(lastX, lastY) ?? scroller;
    const el = scroller;
    const r = el?.getBoundingClientRect();
    const inColumn = !!r && lastX >= r.left && lastX <= r.right;
    const speed = el && inColumn ? edgeSpeed(el, lastY) : 0;
    if (!el || speed === 0) return;
    el.scrollTop += speed;
    // Isi di bawah pointer bergeser: perbarui posisi agar penanda jatuh ikut pindah.
    state = { payload, x: lastX, y: lastY };
    emit();
    scrollFrame = window.setTimeout(autoScroll, 16);
  };

  const move = (ev: PointerEvent) => {
    if (!active) {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < THRESHOLD) return;
      active = true;
      ghost = document.createElement("div");
      ghost.className = payload.kind === "section" ? "drag-ghost drag-ghost--section" : "drag-ghost";
      ghost.textContent = payload.kind === "song" && payload.code ? `${payload.code} · ${payload.title}` : payload.title;
      document.body.appendChild(ghost);
      document.body.classList.add("is-dragging");
    }
    ev.preventDefault();
    if (ghost) ghost.style.transform = `translate(${ev.clientX + 14}px, ${ev.clientY + 10}px)`;
    state = { payload, x: ev.clientX, y: ev.clientY };
    lastX = ev.clientX;
    lastY = ev.clientY;
    if (!scrollFrame) scrollFrame = window.setTimeout(autoScroll, 16);
    const hit = targetAt(ev.clientX, ev.clientY, payload);
    const el = hit && hit[1].onHover ? hit[0] : null;
    if (el !== hoverEl) {
      window.clearTimeout(hoverTimer);
      hoverEl = el;
      if (hit && el) {
        const target = hit[1];
        hoverTimer = window.setTimeout(() => target.onHover?.(payload), target.hoverDelay ?? 450);
      }
    }
    emit();
  };

  const end = (ev: PointerEvent, cancelled: boolean) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", key);
    window.clearTimeout(hoverTimer);
    if (scrollFrame) window.clearTimeout(scrollFrame);
    scrollFrame = 0;
    if (!active) return;
    ghost?.remove();
    document.body.classList.remove("is-dragging");
    // Klik yang menyusul pointerup diabaikan agar butir tidak ikut terpilih.
    const swallow = (c: Event) => {
      c.stopPropagation();
      c.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    const hit = cancelled ? null : targetAt(ev.clientX, ev.clientY, payload);
    state = null;
    emit();
    hit?.[1].onDrop?.(payload, ev.clientX, ev.clientY);
  };
  const up = (ev: PointerEvent) => end(ev, false);
  const cancel = (ev: PointerEvent) => end(ev, true);
  const key = (ev: KeyboardEvent) => {
    if (ev.key === "Escape" && active) end(new PointerEvent("pointercancel"), true);
  };

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("keydown", key);
}
