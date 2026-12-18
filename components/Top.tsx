import Link from "next/link";
import { BackIcon } from "./Icons";

/** Dark header with a back link, a title and an optional line under it. */
export function Top({ back, backLabel, title, sub }: { back: string; backLabel: string; title: string; sub?: string }) {
  return (
    <div className="top" style={{ paddingTop: 8, gap: 6 }}>
      <Link href={back} className="back"><BackIcon />{backLabel}</Link>
      <h1 className="cond" style={{ fontSize: 40, lineHeight: 0.95 }}>{title}</h1>
      {sub && <div style={{ color: "var(--on-dark-soft)" }}>{sub}</div>}
    </div>
  );
}
