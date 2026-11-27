import { BELTS, BELT_SLOTS, beltIndex } from "@/lib/belts";

// Slanted swatches: every belt up to this one is filled, the rest grey.
export function BeltStrip({ belt, size = "sm" }: { belt: string | null; size?: "sm" | "lg" }) {
  const level = belt === "all" ? BELTS.length - 1 : beltIndex(belt);
  const box = size === "lg" ? "h-10 w-7 border-2" : "h-5 w-3.5 border";
  return (
    <span
      role="img"
      aria-label={belt === "all" ? "Dojo belts" : level >= 0 ? `${BELTS[level].name} belt, level ${level + 1} of ${BELT_SLOTS}` : "No belt"}
      className={`inline-flex shrink-0 ${size === "lg" ? "gap-2" : "gap-1"}`}
    >
      {Array.from({ length: BELT_SLOTS }, (_, i) => (
        <span
          key={i}
          className={`${box} -skew-x-12 ${i <= level ? "border-ink" : "border-transparent bg-zinc-200"}`}
          style={i <= level ? { background: BELTS[i].color } : undefined}
        />
      ))}
    </span>
  );
}

// "Blue Belt · asked 2×" tag in the belt's colours. Unknown belt names get a grey tag.
export function BeltChip({ belt, count }: { belt: string; count: number }) {
  const b = BELTS[beltIndex(belt)];
  return (
    <span
      className="inline-block -skew-x-12 px-3 py-0.5 font-display text-sm font-bold"
      style={{ background: b?.tint ?? "#e4e4e7", color: b?.text ?? "#52525b" }}
    >
      <span className="inline-block skew-x-12">
        {b?.name ?? belt} Belt{count > 0 && <span className="font-medium"> · asked {count}×</span>}
      </span>
    </span>
  );
}
