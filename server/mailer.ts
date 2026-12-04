import { createNotification, findSentEmailByIdempotencyKey, getConfig, insertEmailLog, updateEmailLog } from "./db.js";
import { sendEmail } from "./email.js";
import { sanitizeEmailHtml } from "./htmlSanitize.js";

export async function sendConfiguredEmail(input: {
  category: string;
  idempotencyKey?: string;
  recipient: string;
  subject: string;
  body: string;
  html: string;
  adminId?: number;
  registrationId?: number;
  media?: Array<{ fileUrl: string; filename: string; mimeType: string; contentId?: string | null; placement: "INLINE" | "ATTACHMENT" }>;
  retryOf?: number;
}) {
  const config = (await getConfig())?.config;
  const from = config ? `${config.senderName} <${config.senderEmail}>` : "";
  const idempotencyKey =
    input.idempotencyKey ??
    (input.registrationId && (input.category === "ACCEPTANCE" || input.category === "CONFIRMATION")
      ? `${input.category === "ACCEPTANCE" ? "accept" : "confirm"}-${input.registrationId}`
      : null);
  if (idempotencyKey) {
    const alreadySent = await findSentEmailByIdempotencyKey(idempotencyKey);
    if (alreadySent) return { ok: true as const, id: alreadySent.providerMessageId ?? String(alreadySent.id) };
  }
  const logValues = {
    recipient: input.recipient,
    emailType: input.category,
    subject: input.subject,
    registrationId: input.registrationId,
    status: "SENDING" as const,
    sentBy: input.adminId,
    retryOf: input.retryOf,
    idempotencyKey,
  };
  const logId = await insertEmailLog(logValues);
  const safeHtml = sanitizeEmailHtml(input.html);
  const result = await sendEmail({
    from,
    replyTo: config?.replyTo,
    to: [input.recipient],
    subject: input.subject,
    text: input.body,
    html: safeHtml,
    media: input.media,
  });
  if (result.ok) {
    if (logId) await updateEmailLog(logId, { status: "SENT", providerMessageId: result.id });
    return { ok: true as const, id: result.id };
  }
  if (logId) await updateEmailLog(logId, { status: "FAILED", failureReason: result.error });
  await createNotification("Email delivery failed", `${input.category} email to ${input.recipient} failed: ${result.error}`, input.registrationId, "emailFailure");
  return result;
}
