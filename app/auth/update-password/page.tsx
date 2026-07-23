import { AuthControl } from "@/components/auth-control";

export const dynamic = "force-dynamic";

export default function UpdatePasswordPage() {
  return (
    <div className="mx-auto max-w-md py-10">
      <AuthControl mode="password" />
    </div>
  );
}
