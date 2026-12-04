import { handleExpressRequest } from "@server/next-express-bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleExpressRequest(request);
}
