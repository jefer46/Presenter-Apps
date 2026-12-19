import { useEffect, useState } from "react";
import { api, onLiveChange } from "../lib/api";
import type { LiveState } from "../lib/types";
import { SlideRenderer } from "../components/SlideRenderer";

/** Jendela proyektor: hanya menampilkan status Live, tanpa kontrol apa pun. */
export function OutputApp() {
  const [live, setLive] = useState<LiveState>({ mode: "black", slide: null });

  useEffect(() => {
    document.body.classList.add("output");
    // Daftarkan pendengar dulu, lalu ambil status awal, agar tidak ada
    // perubahan yang terlewat di antara keduanya.
    const unlisten = onLiveChange(setLive);
    unlisten.then(() => api.getLive()).then(setLive).catch(console.error);
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  return (
    <main className="output-stage">
      <SlideRenderer
        text={live.slide?.text}
        caption={live.slide?.caption}
        mode={live.mode}
        theme={live.slide?.theme}
        layout={live.slide?.layout}
      />
    </main>
  );
}
