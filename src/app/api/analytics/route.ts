import { authorize, privateHeaders, problem } from "@/lib/documents/server";
import { periodSchema } from "@/lib/analytics/schema";
import { report } from "@/lib/analytics/report";
export async function GET(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const params = new URL(request.url).searchParams;
  const selected = periodSchema.safeParse(params.get("range") ?? undefined);
  if (!selected.success || params.size > 1 || (params.size && !params.has("range")))
    return problem("Use one analytics range of 7, 30, 90 or all.", 400);
  const data = await report(access.client, selected.data);
  if (!data) return problem("Couldn’t load analytics. Check the migration and refresh.", 502);
  return Response.json(data, { headers: privateHeaders });
}
