export const colors = {
  background: "#0f0f0f",
  surface: "#212121",
  surfaceRaised: "#303030",
  border: "#3d3d3d",
  text: "#f1f1f1",
  muted: "#aaaaaa",
  subtle: "#717171",
  accent: "#ff304f",
  accentSoft: "#ff304f26",
  error: "#ff9aa9",
  inverse: "#0f0f0f",
};

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

/** Formats seconds as m:ss or h:mm:ss. */
export function formatTime(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Joins defined, non-empty parts with a middle dot. */
export const dot = (...parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join(" · ");
