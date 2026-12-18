import { AuthPage } from "@/components/auth/auth-page";

export const metadata = { title: "Forgot password" };

export default function Page({ searchParams }: PageProps<"/forgot-password">) {
  return <AuthPage mode="forgot" searchParams={searchParams} />;
}
