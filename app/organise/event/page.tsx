import { Suspense } from "react";
import { EventScreen } from "./EventScreen";

export default function EventPage() {
  return <Suspense><EventScreen /></Suspense>;
}
