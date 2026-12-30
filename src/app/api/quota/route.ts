import { connect } from "@/agent/model";
import { left, LIMITS } from "@/lib/quota";
import { oidc } from "@/lib/stream";
import type { Quota } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const now = connect(oidc(request)) ? await left(request.headers) : null;
  return Response.json({ agent: !!now && now.mine > 0, runsLeft: now?.runs ?? 0, mineLeft: now?.mine ?? 0, runsPerDay: LIMITS.runs } satisfies Quota, { headers: { "Cache-Control": "no-store" } });
}
