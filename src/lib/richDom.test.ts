// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { docFromMarkup, formatDoc, markupFromDoc, plainOf, replaceRange } from "./richDoc";
import { domToOffset, offsetToDom, readDoc, renderDoc } from "./richDom";

const markup = "# *BACAAN*\nP: **Tuhan** baik\n\nJ: {#ef4444|kasih} ==Nya== __kekal__ ~~x~~\n[C]";

function editor(value: string): HTMLDivElement {
  const root = document.createElement("div");
  document.body.appendChild(root);
  renderDoc(root, docFromMarkup(value));
  return root;
}

describe("editor berformat: model", () => {
  it("round-trips markup and never formats P:/J:, # or [V1]", () => {
    expect(markupFromDoc(docFromMarkup(markup))).toBe(markup);
    const doc = docFromMarkup("P: kasih\n[V1]");
    const bold = formatDoc(doc, 0, plainOf(doc).length, { kind: "toggle", key: "bold" })!;
    expect(markupFromDoc(bold)).toBe("P: **kasih**\n[V1]");
  });

  it("typing continues the style before the caret and Enter splits lines", () => {
    let doc = docFromMarkup("**Tuhan** baik");
    doc = replaceRange(doc, 5, 5, "ku").doc;
    expect(markupFromDoc(doc)).toBe("**Tuhanku** baik");
    doc = replaceRange(doc, 7, 8, "\n").doc;
    expect(markupFromDoc(doc)).toBe("**Tuhanku**\nbaik");
    expect(markupFromDoc(replaceRange(doc, 0, plainOf(doc).length, "5 * 3").doc)).toBe("**5 \\* 3**");
  });
});

describe("editor berformat: DOM", () => {
  it("shows formatting without any marker symbols", () => {
    const root = editor(markup);
    expect(root.textContent).toBe("# BACAANP: Tuhan baikJ: kasih Nya kekal x[C]");
    expect(root.textContent).not.toMatch(/[*=_~{}|]/);
    expect(root.querySelector(".rt-b")?.textContent).toBe("Tuhan");
    expect(root.querySelector(".rt-i")?.textContent).toBe("BACAAN");
    expect((root.querySelector("[data-color]") as HTMLElement).style.color).toBeTruthy();
    expect(root.children.length).toBe(5);
    expect(root.children[4].classList.contains("rte__line--tag")).toBe(true);
  });

  it("reads its own rendering back unchanged", () => {
    const root = editor(markup);
    expect(markupFromDoc(readDoc(root))).toBe(markup);
  });

  it("reads browser-made markup (b/i/u tags, br, nested divs)", () => {
    const root = document.createElement("div");
    root.innerHTML = "<div>a <b>b</b> <i>c</i></div><div><br></div><div>d<br>e</div>plain";
    expect(markupFromDoc(readDoc(root))).toBe("a **b** *c*\n\nd\ne\nplain");
  });

  it("maps caret positions both ways", () => {
    const root = editor(markup);
    const plain = plainOf(docFromMarkup(markup));
    for (const pos of [0, 3, 9, 10, 14, 21, 22, plain.indexOf("Nya") + 1, plain.length]) {
      const { node, offset } = offsetToDom(root, pos);
      expect(domToOffset(root, node, offset)).toBe(pos);
    }
  });
});
