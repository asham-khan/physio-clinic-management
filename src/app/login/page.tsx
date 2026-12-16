import { LoginForm } from "@/components/login-form";
import { CLINIC_NAME } from "@/lib/clinic";

export default function LoginPage() {
  return <LoginForm clinicName={CLINIC_NAME} />;
}
