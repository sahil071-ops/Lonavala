import { Suspense } from "react";
import { LogScreen } from "./LogScreen";

// /log?route=ID, /log?route=ID&edit=CLIMB, /log?route=ID&pending=CLIENT_ID
export default function LogPage() {
  return (
    <Suspense>
      <LogScreen />
    </Suspense>
  );
}
