import { Suspense } from "react";
import { WallScreen } from "./WallScreen";

// A static shell: the screen draws itself from the phone's copy of the event,
// so it opens at the crag with no signal.
export default function WallPage() {
  return (
    <Suspense>
      <WallScreen />
    </Suspense>
  );
}
