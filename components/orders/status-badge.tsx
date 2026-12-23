import { Badge } from "@/components/ui/badge";
import type { Tone } from "@/lib/orders/status";
import { cn } from "@/lib/utils";

const TONES: Record<Tone, string> = {
  neutral: "",
  good: "border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  warn: "border-amber-600/30 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  bad: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function StatusBadge({ label, tone }: { label: string; tone: Tone }) {
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", TONES[tone])}>
      {label}
    </Badge>
  );
}
