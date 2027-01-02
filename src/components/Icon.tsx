import type { CSSProperties } from "react";

// Ikon garis buatan sendiri (24×24, mengikuti warna teks). Satu tempat agar
// semua tombol memakai gaya yang sama.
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
  text: "M5 6V4.5h14V6M12 4.5v15M9 19.5h6",
  image: "M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 18M15.5 9.5a1.5 1.5 0 1 0 0-.01",
  square: "M5 5h14v14H5z",
  circle: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z",
  line: "M4 18 20 6",
  undo: "M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12",
  redo: "m15 7 5 5-5 5M20 12H10a6 6 0 0 0 0 12",
  trash: "M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6",
  copy: "M8 8h11v11H8zM5 16V5h11",
  front: "M9 9h11v11H9zM4 4h11v3M4 4v11h3",
  back: "M4 4h11v11H4zM20 9v11H9v-3M20 9h-3",
  bold: "M7 4.5h6a3.75 3.75 0 0 1 0 7.5H7zM7 12h7a3.75 3.75 0 0 1 0 7.5H7z",
  italic: "M10 4.5h8M6 19.5h8M14 4.5 10 19.5",
  underline: "M7 4v7a5 5 0 0 0 10 0V4M5 20h14",
  alignLeft: "M4 6h16M4 10h10M4 14h16M4 18h10",
  alignCenter: "M4 6h16M7 10h10M4 14h16M7 18h10",
  alignRight: "M4 6h16M10 10h10M4 14h16M10 18h10",
  alignTop: "M4 4h16M8 8h8v12H8z",
  alignMiddle: "M4 12h4M16 12h4M8 6h8v12H8z",
  alignBottom: "M4 20h16M8 4h8v12H8z",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  eyeOff: "M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 5.5C18 5.5 21.5 12 21.5 12a16 16 0 0 1-3 3.8M6.4 6.9C3.9 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2",
  edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  palette: "M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.3-1.6-1.3-2.8 0-.9.7-1.5 1.6-1.5h2.2a4.2 4.2 0 0 0 4.2-4.2C20.5 6.6 16.7 3.5 12 3.5zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01",
  shadow: "M5 5h10v10H5zM9 19h10V9",
  outline: "M7 19 11 5h2l4 14M8.5 14h7",
  fill: "M5 13 12 6l6 6-7 7zM19 15s1.5 2 1.5 3a1.5 1.5 0 0 1-3 0c0-1 1.5-3 1.5-3z",
  layers: "m12 4 9 5-9 5-9-5zM3 14l9 5 9-5",
  move: "M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5",
  rotate: "M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4",
  opacity: "M12 3.5a8.5 8.5 0 1 0 0 17zM12 3.5a8.5 8.5 0 0 1 0 17",
  play: "M8 5v14l11-7z",
  stop: "M6 6h12v12H6z",
  monitor: "M3 4.5h18v12H3zM8 20.5h8M12 16.5v4",
  music: "M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5zM4 21.5V5.5M8 7h8",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  sliders: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
  close: "M6 6l12 12M18 6 6 18",
  menu: "M4 6h16M4 12h16M4 18h16",
  check: "M5 12.5 10 17.5 19 7",
  chevronDown: "m6 9 6 6 6-6",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  import: "M12 3v12M7 10l5 5 5-5M4 17v3h16v-3",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  shapes: "M4 13h8v7H4zM16 3.5l4.5 8h-9zM17 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2",
  messageOff: "M4 5h16v11H8l-4 4zM3 3l18 18",
  pause: "M7.5 5h3v14h-3zM13.5 5h3v14h-3z",
  cornerLogo: "M3 4h18v16H3zM14 7h4v4h-4z",
  clearAll: "M4 20h16M7 16 17 6l-3-3L4 13l3 3zM10 9l3 3M18 13l3 3M21 13l-3 3",
  save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
  newDoc: "M6 3h8l4 4v14H6zM14 3v4h4M12 11v6M9 14h6",
  audio: "M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H4zM17 14h3v6h-3z",
  volume: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  repeat: "M5 11V9a2 2 0 0 1 2-2h11M15.5 4 18.5 7l-3 3M19 13v2a2 2 0 0 1-2 2H6M8.5 20l-3-3 3-3",
  prevTrack: "M18 5.5v13L9 12zM6 5.5v13",
  nextTrack: "M6 5.5v13l9-6.5zM18 5.5v13",
  export: "M12 15V3M7 8l5-5 5 5M4 17v3h16v-3",
  zoom: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20M8 10.5h5",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, style, className }: { name: IconName; size?: number; style?: CSSProperties; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "black" || name === "play" || name === "stop" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={style}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
