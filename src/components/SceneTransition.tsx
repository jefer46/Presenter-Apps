import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { SceneEffect, TextEffect } from "../lib/transitions";

interface Props<T> {
  /** Isi yang tampil sekarang. */
  scene: T;
  /** Kunci adegan: bila berubah, adegan lama ditumpuk dan dihilangkan dengan efek. */
  sceneKey: string;
  /** `leaving`: salinan adegan lama (tanpa video berjalan). */
  render: (scene: T, leaving: boolean) => ReactNode;
  textEffect: TextEffect;
  textMs: number;
  sceneEffect: SceneEffect;
  sceneMs: number;
  className?: string;
}

interface Leaving<T> {
  id: number;
  scene: T;
}

let nextId = 1;

/**
 * Wadah tayangan dengan transisi. Teks berganti memakai efek teks (lewat
 * kelas `.slide__fade` di dalam slide); pergantian adegan memakai lapisan
 * adegan lama di atas yang baru, lalu lapisan itu dianimasikan keluar.
 */
export function SceneTransition<T>({
  scene,
  sceneKey,
  render,
  textEffect,
  textMs,
  sceneEffect,
  sceneMs,
  className,
}: Props<T>) {
  const [current, setCurrent] = useState({ key: sceneKey, scene });
  const [leaving, setLeaving] = useState<Leaving<T> | null>(null);

  // Pola "state turunan dari props": dicatat saat render agar adegan lama
  // sudah tertumpuk pada frame pertama adegan baru (tanpa kedipan).
  if (current.key !== sceneKey) {
    setLeaving(sceneEffect === "none" ? null : { id: nextId++, scene: current.scene });
    setCurrent({ key: sceneKey, scene });
  } else if (current.scene !== scene) {
    setCurrent({ key: sceneKey, scene });
  }

  // Cadangan bila animationend tidak terpicu (mis. jendela tersembunyi).
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(null), sceneMs + 150);
    return () => window.clearTimeout(timer);
  }, [leaving, sceneMs]);

  const style = { "--tx-ms": `${textMs}ms`, "--scene-ms": `${sceneMs}ms` } as CSSProperties;
  return (
    <div className={className ? `scene ${className}` : "scene"} data-tx={textEffect} data-scene={sceneEffect} style={style}>
      {render(scene, false)}
      {leaving && (
        <div
          key={leaving.id}
          className="scene__leaving"
          aria-hidden="true"
          onAnimationEnd={(e) => e.target === e.currentTarget && setLeaving(null)}
        >
          {render(leaving.scene, true)}
        </div>
      )}
    </div>
  );
}
