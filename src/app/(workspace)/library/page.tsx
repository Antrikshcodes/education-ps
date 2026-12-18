import { MaterialBrowser } from "@/components/dashboard/material-browser";
import { PageHeader } from "@/components/layout/page-header";

export const metadata = { title: "Library" };

export default function LibraryPage() {
  return (
    <>
      <PageHeader
        title="Library"
        description="Browse sample study materials. PDF uploads are coming later."
      />
      <MaterialBrowser />
    </>
  );
}
