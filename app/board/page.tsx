import { Suspense } from "react";
import { BoardScreen } from "./Board";

export default function BoardPage() {
  return (
    <Suspense>
      <BoardScreen />
    </Suspense>
  );
}
