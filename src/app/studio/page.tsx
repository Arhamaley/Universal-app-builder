import { Suspense } from "react";
import { BuilderStudio } from "@/components/studio/BuilderStudio";

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-300 flex items-center justify-center text-sm">
          Loading Universal App Builder Studio...
        </div>
      }
    >
      <BuilderStudio />
    </Suspense>
  );
}
