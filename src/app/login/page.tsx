import { AuthForm } from "@/components/AuthForm";
import { AuthPageShell } from "@/components/AuthPageShell";

export default function LoginPage() {
  return (
    <AuthPageShell mode="login">
      <AuthForm key="login" mode="login" />
    </AuthPageShell>
  );
}
