import { HeroLine } from "@/components/Hero";
import { JoinClient } from "./JoinClient";

// /join#CODE. The code stays in the fragment, so it never reaches server logs or link previews.
export default function JoinPage() {
  return (
    <main className="screen yellow">
      <div style={{ position: "relative", flex: "1 0 300px", maxHeight: 470 }}>
        <HeroLine />
        <h1 className="cond" style={{ position: "absolute", left: 20, top: 28, width: 200, fontSize: 58, lineHeight: 0.92 }}>
          Three crags. One weekend.
        </h1>
      </div>
      <JoinClient />
    </main>
  );
}
