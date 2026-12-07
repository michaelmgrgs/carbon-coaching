import type { BlockItem } from "@/db/schema";

export function formatLoad(item: Pick<BlockItem, "loadType" | "loadValue">) {
  const v = item.loadValue;
  switch (item.loadType) {
    case "kg":
      return v != null ? `${v} kg` : "";
    case "percent_1rm":
      return v != null ? `${v}% 1RM` : "";
    case "rpe":
      return v != null ? `RPE ${v}` : "";
    case "bodyweight":
      return "bodyweight";
    default:
      return "";
  }
}

/** "5 × 5 @ 75% 1RM", "3 × 8-10 @ RPE 8", "400m". */
export function formatPrescription(item: Pick<BlockItem, "sets" | "reps" | "loadType" | "loadValue">) {
  const volume = item.sets && item.reps ? `${item.sets} × ${item.reps}` : item.sets ? `${item.sets} sets` : item.reps ?? "";
  const load = formatLoad(item);
  return [volume, load && `@ ${load}`].filter(Boolean).join(" ");
}

export const SCORE_HINTS: Record<string, string> = {
  time: "Time, e.g. 12:34",
  rounds_reps: "Rounds + reps, e.g. 5+12",
  reps: "Total reps",
  load: "Heaviest load (kg)",
  distance: "Distance, e.g. 2.4 km",
  calories: "Calories",
};

export function kg(n: number | null | undefined) {
  if (n == null) return "–";
  return `${Number.isInteger(n) ? n : n.toFixed(1)} kg`;
}
