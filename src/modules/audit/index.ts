import crypto from "node:crypto";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getIiDb, type IiTxOrDb } from "../../shared/db";
import { iiAuditLogs, type IiAuditLog } from "../../shared/db/schema/ii";
import {
  createCorrelationId,
  logStructuredEvent,
  sanitizeAuditMetadata,
} from "../../shared/logging";
import { getIiMemoryStore } from "../administration/memoryStore";

export type RecordAuditInput = {
  actorAdminId?: string | null;
  actorEmailSnapshot?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  correlationId?: string;
  summary?: Record<string, unknown>;
  ipHash?: string | null;
};

export type ListAuditFilter = {
  action?: string;
  entityType?: string;
  search?: string;
  limit?: number;
};

export async function recordAuditEvent(
  txOrDb: IiTxOrDb | null,
  input: RecordAuditInput,
): Promise<IiAuditLog> {
  const correlationId = input.correlationId || createCorrelationId();
  const sanitizedSummary = (sanitizeAuditMetadata(input.summary ?? {}) ?? {}) as Record<
    string,
    unknown
  >;
  const actorEmailSnapshot = (input.actorEmailSnapshot || "system").trim() || "system";

  const db = txOrDb ?? (await getIiDb());
  if (db) {
    const [inserted] = await db
      .insert(iiAuditLogs)
      .values({
        actorAdminId: input.actorAdminId ?? null,
        actorEmailSnapshot,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        correlationId,
        summary: sanitizedSummary,
        ipHash: input.ipHash ?? null,
      })
      .returning();

    logStructuredEvent({
      severity: "info",
      module: "audit",
      action: input.action,
      correlationId,
      entityRef: `${input.entityType}:${input.entityId}`,
    });

    return inserted;
  }

  const store = getIiMemoryStore();
  const row: IiAuditLog = {
    id: crypto.randomUUID(),
    actorAdminId: input.actorAdminId ?? null,
    actorEmailSnapshot,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    correlationId,
    summary: sanitizedSummary,
    ipHash: input.ipHash ?? null,
    createdAt: new Date(),
  };
  store.auditLogs.unshift(row);

  logStructuredEvent({
    severity: "info",
    module: "audit",
    action: input.action,
    correlationId,
    entityRef: `${input.entityType}:${input.entityId}`,
  });

  return row;
}

export async function listAuditEvents(
  filter: ListAuditFilter = {},
): Promise<IiAuditLog[]> {
  const limit = Math.max(1, Math.min(200, filter.limit ?? 50));
  const db = await getIiDb();

  if (db) {
    const conditions = [];
    if (filter.action?.trim()) {
      conditions.push(eq(iiAuditLogs.action, filter.action.trim()));
    }
    if (filter.entityType?.trim()) {
      conditions.push(eq(iiAuditLogs.entityType, filter.entityType.trim()));
    }
    if (filter.search?.trim()) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push(
        or(
          ilike(iiAuditLogs.action, pattern),
          ilike(iiAuditLogs.entityType, pattern),
          ilike(iiAuditLogs.entityId, pattern),
          ilike(iiAuditLogs.actorEmailSnapshot, pattern),
          ilike(iiAuditLogs.correlationId, pattern),
        )!,
      );
    }

    const query = db
      .select()
      .from(iiAuditLogs)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(iiAuditLogs.createdAt))
      .limit(limit);

    return query;
  }

  const store = getIiMemoryStore();
  const searchLower = filter.search?.trim().toLowerCase() ?? "";
  return store.auditLogs
    .filter(entry => {
      if (filter.action?.trim() && entry.action !== filter.action.trim()) return false;
      if (filter.entityType?.trim() && entry.entityType !== filter.entityType.trim()) {
        return false;
      }
      if (searchLower) {
        const hay = `${entry.action} ${entry.entityType} ${entry.entityId} ${entry.actorEmailSnapshot} ${entry.correlationId}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    })
    .slice(0, limit);
}
