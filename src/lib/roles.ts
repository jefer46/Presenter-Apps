// Simbol peran di liturgi: P (pemimpin), J (jemaat), P+J (bersama).

export const ROLE_LINE = /^(P\s*\+\s*J|P|J|Pnt|Pemimpin|Jemaat|Semua)\s*:\s*(.*)$/i;

export type RoleKind = "leader" | "people" | "together";

/** Jenis peran untuk warna kotak simbolnya. */
export function roleKind(role: string): RoleKind {
  const r = role.replace(/\s+/g, "").toUpperCase();
  if (r === "P+J" || r === "SEMUA") return "together";
  if (r === "J" || r === "JEMAAT") return "people";
  return "leader";
}

/** "p+J" → "P+J", "Pemimpin" → "PEMIMPIN". */
export function roleLabel(role: string): string {
  return role.replace(/\s+/g, "").toUpperCase();
}

/** Memecah baris "P: teks" menjadi simbol dan teksnya. */
export function splitRole(line: string): { role: string; kind: RoleKind; text: string } | null {
  const m = ROLE_LINE.exec(line);
  return m ? { role: roleLabel(m[1]), kind: roleKind(m[1]), text: m[2] } : null;
}
