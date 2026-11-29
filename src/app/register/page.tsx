import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

export default function RegisterPage() {
  return (
    <main className="bg-fintech-mesh flex min-h-screen items-center justify-center px-4 py-12">
      <Suspense
        fallback={
          <div className="h-96 w-full max-w-md animate-pulse rounded-3xl bg-white" />
        }
      >
        <AuthForm mode="register" />
      </Suspense>
    </main>
  );
}
