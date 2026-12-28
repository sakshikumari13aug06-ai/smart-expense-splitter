import { AuthForm } from "@/components/AuthForm";
import { AuthPageShell } from "@/components/AuthPageShell";

export default function RegisterPage() {
  return (
    <AuthPageShell mode="register">
      <AuthForm key="register" mode="register" />
    </AuthPageShell>
  );
}
