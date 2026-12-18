import { redirect } from "next/navigation";
import { getViewer } from "@/lib/server/auth";
import { HeroLine } from "@/components/Hero";
import { SignInForm } from "./SignInForm";

export default async function SignInPage() {
  if (await getViewer()) redirect("/");
  return (
    <main className="screen yellow">
      <div style={{ position: "relative", flex: "1 0 300px", maxHeight: 470 }}>
        <HeroLine />
        <h1 className="cond" style={{ position: "absolute", left: 20, top: 28, width: 200, fontSize: 58, lineHeight: 0.92 }}>
          Three crags. One weekend.
        </h1>
      </div>
      <SignInForm />
    </main>
  );
}
