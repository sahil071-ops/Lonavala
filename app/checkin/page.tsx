import { Suspense } from "react";
import { CheckinScreen } from "./CheckinScreen";

export default function CheckinPage() {
  return (
    <Suspense>
      <CheckinScreen />
    </Suspense>
  );
}
