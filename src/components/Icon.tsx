/** Ikon garis sederhana (24×24, stroke currentColor) untuk antarmuka operator. */
const PATHS = {
  library: "M4 4h4v16H4zM10 4h4v16h-4zM15.5 5.2l3.9-1 3.6 15.4-3.9 1z",
  service: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  songs: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  bible: "M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5 2.5 2.5 0 0 0 6.5 24H20M12 7v6M9 10h6",
  media: "M3 5h18v14H3zM3 15l5-5 5 5M13 13l3-3 5 5M15.5 8.5h.01",
  projector: "M3 4h18v12H3zM8 20h8M12 16v4",
  stage: "M3 4h18v16H3zM3 10h18M9 10v10",
  logo: "M12 3v18M6 8h12",
  clear: "M4 20h16M7 16 17 6l-3-3L4 13l3 3zM10 9l3 3",
  black: "M4 4h16v16H4z",
  theme: "M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-.9-.6-1.2-.6-2 0-.8.7-1.5 1.5-1.5H17a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.5 11h.01M10 7h.01M15 7h.01",
  timer: "M12 8v5l3 2M9 2h6M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16z",
  message: "M4 5h16v11H8l-4 4z",
  sun: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  settings: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const filled = name === "black";
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
