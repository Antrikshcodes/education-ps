import { AuthPage } from "@/components/auth/auth-page";
import { requireViewer } from "@/lib/viewer";

export const metadata = { title: "Reset password" };

export default async function Page({ searchParams }: PageProps<"/reset-password">) {
  await requireViewer();
  return <AuthPage mode="reset" searchParams={searchParams} />;
}
