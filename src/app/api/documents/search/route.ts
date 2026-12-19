import { z } from "zod";
import { readCommand } from "@/lib/ai/request";
import { authorize, privateHeaders, problem } from "@/lib/documents/server";

// Keep personal search terms out of URLs, referrers and request logs.
const search = z.strictObject({
  query: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[^\p{Cc}]+$/u),
});
export async function POST(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const input = await readCommand(request, search, 1024, "Search with 1 to 80 characters.");
  if (input instanceof Response) return input;
  const { data, error } = await access.client.rpc("search_documents", { p_query: input.query });
  if (error) return problem("Search is unavailable. Open My Library to browse your PDFs.", 502);
  return Response.json({ documents: data }, { headers: privateHeaders });
}
