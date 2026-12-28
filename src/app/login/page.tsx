import { AuthForm } from "@/components/AuthForm";

export default function LoginPage() {
  return (
    <main className="bg-fintech-mesh flex min-h-dvh flex-col items-center px-4 py-8 sm:py-12">
      <div className="my-auto flex w-full justify-center">
        <AuthForm key="login" mode="login" />
      </div>
    </main>
  );
}
