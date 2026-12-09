import { Suspense } from "react";
import { LoginClient } from "@/components/auth/LoginClient";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
          Loading sign-in...
        </div>
      }
    >
      <LoginClient />
    </Suspense>
  );
}
