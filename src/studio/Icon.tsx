const paths = {
  viewer:
    "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
  background: "M3 5h18v14H3z M3 16l6-6 5 5 3-3 4 4 M16 8h.1",
  atmosphere:
    "M9 3l1.8 6.2L17 11l-6.2 1.8L9 19l-1.8-6.2L1 11l6.2-1.8z M19 3v5m-2.5-2.5h5M18 16v6m-3-3h6",
  subject: "M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5",
  visualEffects: "M3 18L16 5l3 3L6 21z M13 8l3 3 M6 2v6M3 5h6 M19 14v6m-3-3h6",
  branding: "M4 8V4h16v4M12 4v16m-4 0h8",
  environmentalLighting:
    "M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.8 1.8M18 18l2 2M4 20l2-2M18 6l2-2M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  off: "M3 3l18 18 M2 12q2-3 4-4m4-3q6-1 12 7l-3 4m-4 2Q8 21 2 12",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  down: "M6 9l6 6 6-6",
  prev: "M5 5v14 M19 5L8 12l11 7z",
  next: "M19 5v14 M5 5l11 7-11 7z",
  play: "M6 3l14 9-14 9z",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  loop: "M4 11V9a3 3 0 013-3h13l-3-3m3 3-3 3M20 13v2a3 3 0 01-3 3H4l3 3m-3-3 3-3",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  zones:
    "M3 3h4m4 0h2m4 0h4M3 7v2m0 6v2M21 7v2m0 6v2M3 21h4m4 0h2m4 0h4M8 8h8v8H8z",
  marker: "M12 3l8 9-8 9-8-9z",
  layers: "M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  tune: "M3 6h9m4 0h5M3 12h3m4 0h11M3 18h12m4 0h2M12 4h4v4h-4zM6 10h4v4H6zm9 6h4v4h-4z",
  monitor: "M3 4h18v13H3zM8 21h8m-4-4v4",
  link: "M9 15l6-6M7 12l-2 2a4 4 0 0 0 6 6l3-3m-4-10 3-3a4 4 0 0 1 6 6l-2 2",
  close: "M5 5l14 14M5 19L19 5",
};
export function Icon({
  name,
  size = 17,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={name === "play" || name === "pause" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
