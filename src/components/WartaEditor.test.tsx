// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WartaEditor } from "./WartaEditor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom tidak punya scrollTo (dipakai pratinjau untuk menggulir ke ibadah yang dibuka).
Element.prototype.scrollTo = () => undefined;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("WartaEditor", () => {
  it("membuat warta baru dari layar awal tanpa error (jumlah hook tetap)", async () => {
    const onError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <WartaEditor
          item={{ kind: "warta", title: "Warta Jemaat", body: "" } as never}
          churchName="Jemaat Contoh"
          serviceDate="2026-12-27"
          onSave={() => undefined}
          onClose={() => undefined}
        />,
      );
    });
    const create = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Buat Warta"));
    expect(create).toBeTruthy();
    await act(async () => create!.click());
    expect(host.querySelector(".warta-ed")).toBeTruthy();
    expect(host.textContent).toContain("Ibadah & Kegiatan");
    expect(onError).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    onError.mockRestore();
  });
});
