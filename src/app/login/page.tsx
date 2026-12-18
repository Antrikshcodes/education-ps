import { AuthPage } from "@/components/auth/auth-page";

export const metadata = { title: "Sign in" };

export default function Page({ searchParams }: PageProps<"/login">) {
  return <AuthPage signup={false} searchParams={searchParams} />;
}
