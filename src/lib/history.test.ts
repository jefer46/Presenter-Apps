import { describe, expect, it } from "vitest";
import { HandleMap, UndoHistory, historyKey } from "./history";

function counter() {
  const state = { value: 0 };
  const change = (delta: number, label = `+${delta}`) => {
    state.value += delta;
    return {
      label,
      undo: async () => {
        state.value -= delta;
      },
      redo: async () => {
        state.value += delta;
      },
    };
  };
  return { state, change };
}

describe("UndoHistory", () => {
  it("undoes and redoes in order", async () => {
    const h = new UndoHistory();
    const { state, change } = counter();
    h.push(change(1));
    h.push(change(10));
    expect(state.value).toBe(11);
    expect((await h.undo())?.label).toBe("+10");
    expect(state.value).toBe(1);
    await h.undo();
    expect(state.value).toBe(0);
    expect(await h.undo()).toBeNull();
    await h.redo();
    await h.redo();
    expect(state.value).toBe(11);
    expect(await h.redo()).toBeNull();
  });

  it("a new change clears redo", async () => {
    const h = new UndoHistory();
    const { state, change } = counter();
    h.push(change(1));
    await h.undo();
    h.push(change(5));
    expect(h.canRedo).toBe(false);
    expect(state.value).toBe(5);
  });

  it("keeps only the newest entries", async () => {
    const h = new UndoHistory(2);
    const { state, change } = counter();
    h.push(change(1));
    h.push(change(2));
    h.push(change(4));
    await h.undo();
    await h.undo();
    expect(await h.undo()).toBeNull();
    expect(state.value).toBe(1);
  });

  it("runs rapid presses one after another and drops failed steps", async () => {
    const h = new UndoHistory();
    const order: string[] = [];
    const slow = (name: string, ms: number) => ({
      label: name,
      undo: () => new Promise<void>((r) => setTimeout(() => (order.push(name), r()), ms)),
      redo: async () => undefined,
    });
    h.push(slow("a", 1));
    h.push(slow("b", 20));
    await Promise.all([h.undo(), h.undo()]);
    expect(order).toEqual(["b", "a"]);

    h.push({ label: "bad", undo: () => Promise.reject(new Error("x")), redo: async () => undefined });
    await expect(h.undo()).rejects.toThrow("x");
    // Langkah gagal dibuang: tidak bisa diurungkan lagi, juga tidak bisa diulang.
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });
});

describe("HandleMap", () => {
  it("shares a handle per id and detaches deleted ones", () => {
    const m = new HandleMap();
    const a = m.get(5);
    expect(m.get(5)).toBe(a);
    m.forget(a);
    const fresh = m.get(5); // id 5 dipakai ulang oleh data baru
    expect(fresh).not.toBe(a);
    m.adopt(a, 9); // data lama dipulihkan dengan id baru
    expect(a.id).toBe(9);
    expect(m.get(9)).toBe(a);
    expect(m.get(5)).toBe(fresh);
  });
});

describe("historyKey", () => {
  const k = (key: string, mods: Partial<KeyboardEvent> = {}) =>
    historyKey({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });
  it("maps shortcuts", () => {
    expect(k("z", { ctrlKey: true })).toBe("undo");
    expect(k("Z", { ctrlKey: true, shiftKey: true })).toBe("redo");
    expect(k("y", { ctrlKey: true })).toBe("redo");
    expect(k("z", { metaKey: true })).toBe("undo");
    expect(k("z")).toBeNull();
    expect(k("z", { ctrlKey: true, altKey: true })).toBeNull();
  });
});
