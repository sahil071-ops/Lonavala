import { Suspense } from "react";
import { PeopleScreen } from "./PeopleScreen";

export default function PeoplePage() {
  return <Suspense><PeopleScreen /></Suspense>;
}
