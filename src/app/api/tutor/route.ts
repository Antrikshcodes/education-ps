import { z } from "zod";
import { authorize, privateHeaders, problem } from "@/lib/documents/server";
import { conversation, library, sessions } from "@/lib/tutor/store";

const lookup = z.strictObject({
  document: z.uuid().optional(),
  session: z.uuid().optional(),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
});

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const parsed = lookup.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success || (parsed.data.session && !parsed.data.document))
    return problem("Invalid tutor selection.", 400);
  const { document, session, offset } = parsed.data;
  if (document && session) {
    const result = await conversation(access, document, session, offset, 30);
    if (result instanceof Response) return result;
    return Response.json(
      { messages: result.messages, more: result.more },
      { headers: privateHeaders },
    );
  }
  const result = document
    ? await sessions(access, document, offset)
    : await library(access, offset);
  if (result instanceof Response) return result;
  return Response.json(result, { headers: privateHeaders });
}
