import { NextResponse } from "next/server";
import { getPublicCohortRegistrationForm } from "@modules/registrations/service";
import { NotFoundError, toSafeErrorPayload } from "@src/shared/errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const payload = await getPublicCohortRegistrationForm(slug);
    if (!payload) {
      throw new NotFoundError("Cohort not found.");
    }
    return NextResponse.json({ ok: true, ...payload });
  } catch (error) {
    const { statusCode, body } = toSafeErrorPayload(error);
    return NextResponse.json(body, { status: statusCode });
  }
}
