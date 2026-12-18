import { Suspense } from "react";
import { LoggedScreen } from "./LoggedScreen";

// /logged?c=CLIENT_ID: the climb as the server has it, or as it waits in the outbox.
export default function LoggedPage() {
  return (
    <Suspense>
      <LoggedScreen />
    </Suspense>
  );
}
