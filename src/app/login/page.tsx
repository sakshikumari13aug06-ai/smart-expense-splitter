import { AuthForm } from "@/components/AuthForm";

export default function LoginPage() {
  return (
    <main className="bg-fintech-mesh flex min-h-screen items-center justify-center px-4 py-12">
      <AuthForm key="login" mode="login" />
    </main>
  );
}
