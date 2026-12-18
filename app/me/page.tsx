import { Suspense } from "react";
import { MeScreen } from "./MeScreen";

export default function MePage() {
  return (
    <Suspense>
      <MeScreen />
    </Suspense>
  );
}
