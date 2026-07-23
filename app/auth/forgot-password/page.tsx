import { AuthControl } from "@/components/auth-control";

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-md py-10">
      <AuthControl mode="recovery" />
    </div>
  );
}
