import { Star } from "lucide-react";

export function Stars({ n, size = "size-4" }: { n: number; size?: string }) {
  return (
    <span className="inline-flex" role="img" aria-label={`${n} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`${size} ${i <= Math.round(n) ? "fill-current text-[var(--g-cereales)]" : "text-border"}`} aria-hidden />)}
    </span>
  );
}
