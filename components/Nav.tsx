import Link from "next/link";
import { BoardIcon, MeIcon, WallIcon } from "./Icons";

export function Nav({ current }: { current: "wall" | "board" | "me" }) {
  return (
    <nav className="nav" aria-label="Main">
      <Link href="/" aria-current={current === "wall" ? "page" : undefined}><WallIcon />Wall</Link>
      <Link href="/board" aria-current={current === "board" ? "page" : undefined}><BoardIcon />Board</Link>
      <Link href="/me" aria-current={current === "me" ? "page" : undefined}><MeIcon />Me</Link>
    </nav>
  );
}
