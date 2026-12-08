import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@server/local-auth";
import { PERMISSIONS } from "@modules/administration/permissions";
import {
  assignOrganisationToCohort,
  assignPersonToCohort,
  listPeopleAndOrganisations,
  removeCohortAssignment,
  saveOrganisation,
  savePerson,
} from "@modules/people/service";
import { requirePermission } from "@src/shared/auth/session";
import {
  PermissionDeniedError,
  toSafeErrorPayload,
  ValidationError,
} from "@src/shared/errors";
import { createCorrelationId, logStructuredEvent } from "@src/shared/logging";
import { extractRequestIp, hashIpAddress } from "@src/shared/validation";

const postPeopleSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_person"),
    personId: z.string().uuid().optional(),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("save_organisation"),
    organisationId: z.string().uuid().optional(),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("assign_person"),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("assign_organisation"),
    payload: z.record(z.string(), z.unknown()),
  }),
]);

const deleteAssignmentSchema = z.object({
  kind: z.enum(["person", "organisation"]),
  assignmentId: z.string().uuid(),
});

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.PEOPLE_MANAGE);
    const data = await listPeopleAndOrganisations();
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function POST(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.PEOPLE_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const parsed = postPeopleSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid people directory payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    const data = parsed.data;

    if (data.action === "save_person") {
      const person = await savePerson({
        actor,
        personId: data.personId,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, person });
    }

    if (data.action === "save_organisation") {
      const organisation = await saveOrganisation({
        actor,
        organisationId: data.organisationId,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, organisation });
    }

    if (data.action === "assign_person") {
      const assignment = await assignPersonToCohort({
        actor,
        payload: data.payload,
        correlationId,
        ipHash,
      });
      return NextResponse.json({ ok: true, assignment });
    }

    const assignment = await assignOrganisationToCohort({
      actor,
      payload: data.payload,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true, assignment });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "people",
      action: "people.post_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}

export async function PATCH(request: Request) {
  return POST(request);
}

export async function DELETE(request: Request) {
  const correlationId = createCorrelationId();
  try {
    if (!isSameOriginRequest(request)) {
      throw new PermissionDeniedError("Invalid request origin.");
    }
    const actor = await requirePermission(PERMISSIONS.PEOPLE_MANAGE);
    const rawBody = await request.json().catch(() => null);
    const parsed = deleteAssignmentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message || "Invalid unassign payload.",
      );
    }

    const ipHash = hashIpAddress(extractRequestIp(request));
    await removeCohortAssignment({
      actor,
      kind: parsed.data.kind,
      assignmentId: parsed.data.assignmentId,
      correlationId,
      ipHash,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logStructuredEvent({
      severity: "warn",
      module: "people",
      action: "people.delete_failed",
      correlationId,
      errorCode: error instanceof Error ? error.name : "ERROR",
    });
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
