import { AuthPage } from "@/components/auth/auth-page";

export const metadata = { title: "Create account" };

export default function Page({ searchParams }: PageProps<"/signup">) {
  return <AuthPage signup={true} searchParams={searchParams} />;
}
