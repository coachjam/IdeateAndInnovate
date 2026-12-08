import { NextResponse } from "next/server";
import { PERMISSIONS } from "@modules/administration/permissions";
import { exportRegistrationsCsv } from "@modules/registrations/service";
import type { RegistrationStatus } from "@src/shared/db/schema/ii";
import { requirePermission } from "@src/shared/auth/session";
import { toSafeErrorPayload } from "@src/shared/errors";
import { createCorrelationId } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const VALID_STATUSES = new Set<string>([
  "pending",
  "accepted",
  "rejected",
  "waitlisted",
  "withdrawn",
]);

export async function GET(request: Request) {
  const correlationId = createCorrelationId();
  try {
    const actor = await requirePermission(PERMISSIONS.REGISTRATIONS_EXPORT);
    const { searchParams } = new URL(request.url);
    const cohortId = searchParams.get("cohortId")?.trim() || "";
    const statusRaw = searchParams.get("status")?.trim() || "";
    const search = searchParams.get("search")?.trim() || "";
    const status = VALID_STATUSES.has(statusRaw)
      ? (statusRaw as RegistrationStatus)
      : "";

    const ipHash = hashIpAddress(extractRequestIp(request));
    const exported = await exportRegistrationsCsv({
      actor,
      cohortId,
      status,
      search,
      correlationId,
      ipHash,
    });

    return new NextResponse(exported.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
