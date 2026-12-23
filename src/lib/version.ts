import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";

let cached: string | null = null;

/**
 * Nomor versi aplikasi (dari tauri.conf.json). Setiap build di CI menaikkan
 * angka terakhirnya (nomor build), sehingga installer baru selalu versi lebih tinggi.
 */
export function useAppVersion(): string | null {
  const [version, setVersion] = useState(cached);
  useEffect(() => {
    if (cached) return;
    getVersion()
      .then((v) => {
        cached = v;
        setVersion(v);
      })
      .catch(() => setVersion(null));
  }, []);
  return version;
}
