import { AuthForm } from "@/components/AuthForm";

export default function RegisterPage() {
  return (
    <main className="bg-fintech-mesh flex min-h-screen items-center justify-center px-4 py-12">
      <AuthForm key="register" mode="register" />
    </main>
  );
}
