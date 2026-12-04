import crypto from "node:crypto";
import { and, desc, eq, gt, ilike, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  adminInvites,
  auditLogs,
  communityLinks,
  contactSubmissions,
  emailConfig,
  emailLogs,
  emailMedia,
  emailTemplates,
  InsertContactSubmission,
  InsertPartnershipRequest,
  InsertProgram,
  InsertScheduledEmailRule,
  InsertUser,
  notificationPreferences,
  notifications,
  partnershipRequests,
  Program,
  programs,
  programSpeakers,
  programWebinarDetails,
  Registration,
  registrations,
  ScheduledEmailRule,
  scheduledEmailDeliveries,
  scheduledEmailRules,
  siteSettings,
  Speaker,
  speakers,
  User,
  users,
} from "../drizzle/schema.js";
import { ENV } from "./_core/env.js";
import { DEFAULT_BODY, DEFAULT_HTML, DEFAULT_SUBJECT } from "./email.js";
import { sanitizeEmailHtml } from "./htmlSanitize.js";

let _db: ReturnType<typeof drizzle> | null = null;
let _dbUrl: string | null = null;
let _warnedMemoryDb = false;

// `prepare: false` is required when connecting through Supabase's Supavisor
// transaction-mode pooler (the 6543 connection string) — that pooler does
// not support prepared statements. Harmless against the direct/session
// connection string too, so it's left on unconditionally.
export async function getDb() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    if (_db && _dbUrl === url) return _db;
    const client = postgres(url, { prepare: false, ssl: "require" });
    _db = drizzle(client);
    _dbUrl = url;
    return _db;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[db] DATABASE_URL or POSTGRES_URL must be configured in production.",
    );
  }

  if (
    process.env.ALLOW_MEMORY_DB === "true" ||
    process.env.AI_STUDIO_PREVIEW === "true" ||
    process.env.AIS_PREVIEW === "true" ||
    process.env.HOSTNAME?.includes("run.app") ||
    (process.env.VITEST !== "true" && (!process.env.DATABASE_URL && !process.env.POSTGRES_URL))
  ) {
    if (!_warnedMemoryDb) {
      _warnedMemoryDb = true;
      console.warn(
        "[db] WARNING: No database URL configured (AI Studio preview environment) — automatically using ephemeral in-memory mock store. Data will NOT persist across restarts.",
      );
    }
    return null;
  }

  throw new Error(
    "[db] No database configured. Set DATABASE_URL (or POSTGRES_URL), or set ALLOW_MEMORY_DB=true for ephemeral local development.",
  );
}

// --- In-memory mock fallback when DATABASE_URL / POSTGRES_URL is not configured ---
type EmailConfigRow = typeof emailConfig.$inferSelect;
type EmailTemplateRow = typeof emailTemplates.$inferSelect;
type EmailMediaRow = typeof emailMedia.$inferSelect;
type EmailLogRow = typeof emailLogs.$inferSelect;
type NotificationRow = typeof notifications.$inferSelect;
type NotificationPrefRow = typeof notificationPreferences.$inferSelect;
type AuditLogRow = typeof auditLogs.$inferSelect;
type AdminInviteRow = typeof adminInvites.$inferSelect;
type ProgramWebinarRow = typeof programWebinarDetails.$inferSelect;
type ProgramSpeakerRow = typeof programSpeakers.$inferSelect;
type CommunityLinkRow = typeof communityLinks.$inferSelect;
type SiteSettingsRow = typeof siteSettings.$inferSelect;
type PartnershipRow = typeof partnershipRequests.$inferSelect;
type ContactRow = typeof contactSubmissions.$inferSelect;
type ScheduledDeliveryRow = typeof scheduledEmailDeliveries.$inferSelect;

const DEFAULT_GROUP_LINK = "https://chat.whatsapp.com/JCX4hLJol0sDbzH4PpJGms?s=cl&p=a&mlu=4&ilr=4";
const DEFAULT_CHANNEL_LINK = "https://whatsapp.com/channel/0029VbD8HWH6mYPIo9ONqD1c";

function createMockStore() {
  const now = new Date();
  let nextId = 10;
  const genId = () => ++nextId;

  const seededProgram: Program = {
    id: 1,
    slug: "a-balanced-human-in-the-ai-era",
    title: "A Balanced Human in the AI Era",
    shortDescription: "Balancing Artificial Intelligence with Human Intelligence as a Student.",
    fullDescription: "Three coaches, three perspectives on staying human, working with AI, and creating in the AI era.",
    coverImageUrl: null,
    type: "WEBINAR",
    status: "UPCOMING",
    startAt: null,
    durationMinutes: 60,
    locationOrPlatform: "Telegram (live)",
    whatParticipantsWillLearn: "How to stay human in an AI era\nHow to learn and work with AI as a student\nHow creativity thrives alongside AI",
    whoItsFor: "Students, young creatives, beginner developers, designers and AI learners.",
    registrationEnabled: true,
    registrationDeadline: null,
    registrationCtaLabel: "Register Now",
    additionalResources: null,
    whatsappLinkOverride: null,
    telegramLinkOverride: null,
    takeawayCourseTitle: "Vibe Coding + Deployment + SEO",
    takeawayCourseUrl: null,
    seoTitle: null,
    seoDescription: null,
    seoImageUrl: null,
    publishedAt: now,
    archivedAt: null,
    createdBy: null,
    createdAt: now,
    updatedBy: null,
    updatedAt: now,
  };

  const seededWebinar: ProgramWebinarRow = {
    id: 1,
    programId: 1,
    subtitle: "Balancing Artificial Intelligence with Human Intelligence as a Student.",
    joinLink: null,
    recordingUrl: null,
    highlights: null,
  };

  const seededSpeakers: Speaker[] = [
    { id: 1, name: "Coach Ebunella", photoUrl: null, role: "The Human", bio: null, socialLinks: null, website: null, createdAt: now, updatedAt: now },
    { id: 2, name: "Coach Jam", photoUrl: null, role: "The AI User", bio: null, socialLinks: null, website: null, createdAt: now, updatedAt: now },
    { id: 3, name: "Coach Opeyemi", photoUrl: null, role: "The Creator", bio: null, socialLinks: null, website: null, createdAt: now, updatedAt: now },
  ];

  const seededProgramSpeakers: ProgramSpeakerRow[] = [
    { id: 1, programId: 1, speakerId: 1, topic: "Staying Human in an AI Era", displayOrder: 0 },
    { id: 2, programId: 1, speakerId: 2, topic: "Learning & Working With AI as a Student", displayOrder: 1 },
    { id: 3, programId: 1, speakerId: 3, topic: "Creativity in the AI Era", displayOrder: 2 },
  ];

  const seededLinks: CommunityLinkRow[] = [
    {
      id: 1,
      key: "whatsapp-group",
      label: "IDEATE & INNOVATE WhatsApp Community",
      platform: "whatsapp",
      url: DEFAULT_GROUP_LINK,
      description: null,
      isActive: true,
      displayOrder: 0,
      updatedBy: null,
      updatedAt: now,
    },
  ];

  const seededSiteSettings: SiteSettingsRow = {
    id: 1,
    featuredProgramId: 1,
    heroHeadline: null,
    heroSubheadline: null,
    aboutShortText: null,
    updatedBy: null,
    updatedAt: now,
  };

  const seededTemplate: EmailTemplateRow = {
    id: 1,
    category: "ACCEPTANCE",
    subject: DEFAULT_SUBJECT,
    body: DEFAULT_BODY,
    htmlBody: DEFAULT_HTML(DEFAULT_BODY.replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>")),
    groupLink: DEFAULT_GROUP_LINK,
    channelLink: DEFAULT_CHANNEL_LINK,
    updatedBy: null,
    updatedAt: now,
  };

  const seededPrefs: NotificationPrefRow = {
    id: 1,
    masterEnabled: true,
    newRegistration: true,
    emailFailure: true,
    adminEvents: true,
    updatedBy: null,
    updatedAt: now,
  };

  return {
    genId,
    users: [] as User[],
    registrations: [] as Registration[],
    adminInvites: [] as AdminInviteRow[],
    emailConfig: [] as EmailConfigRow[],
    emailTemplates: [seededTemplate] as EmailTemplateRow[],
    emailMedia: [] as EmailMediaRow[],
    emailLogs: [] as EmailLogRow[],
    notifications: [] as NotificationRow[],
    notificationPreferences: [seededPrefs] as NotificationPrefRow[],
    auditLogs: [] as AuditLogRow[],
    programs: [seededProgram] as Program[],
    programWebinarDetails: [seededWebinar] as ProgramWebinarRow[],
    speakers: seededSpeakers,
    programSpeakers: seededProgramSpeakers,
    communityLinks: seededLinks,
    siteSettings: [seededSiteSettings] as SiteSettingsRow[],
    partnershipRequests: [] as PartnershipRow[],
    contactSubmissions: [] as ContactRow[],
    scheduledEmailRules: [] as ScheduledEmailRule[],
    scheduledEmailDeliveries: [] as ScheduledDeliveryRow[],
  };
}

const globalForMock = globalThis as typeof globalThis & {
  __tnmMockStore?: ReturnType<typeof createMockStore>;
};

const mock = (globalForMock.__tnmMockStore ??= createMockStore());

function matchesSearch(fields: Array<string | null | undefined>, search?: string) {
  if (!search) return true;
  const q = search.toLowerCase();
  return fields.some(f => (f ?? "").toLowerCase().includes(q));
}

export async function upsertUser(user: InsertUser) {
  const db = await getDb();
  if (!db) {
    if (!user.openId) return;
    const existing = mock.users.find(u => u.openId === user.openId);
    const now = new Date();
    if (existing) {
      existing.name = user.name ?? null;
      existing.email = user.email ?? null;
      existing.loginMethod = user.loginMethod ?? null;
      existing.lastSignedIn = user.lastSignedIn ?? now;
      existing.updatedAt = now;
      if (user.role) existing.role = user.role;
      else if (user.openId === ENV.ownerOpenId) existing.role = "admin";
    } else {
      mock.users.push({
        id: mock.genId(),
        openId: user.openId,
        name: user.name ?? null,
        email: user.email ?? null,
        passwordHash: user.passwordHash ?? null,
        loginMethod: user.loginMethod ?? "local",
        role: user.role ?? (user.openId === ENV.ownerOpenId ? "admin" : "user"),
        createdAt: now,
        updatedAt: now,
        lastSignedIn: user.lastSignedIn ?? now,
      });
    }
    return;
  }
  if (!user.openId) return;
  const values: InsertUser = { openId: user.openId, name: user.name ?? null, email: user.email ?? null, loginMethod: user.loginMethod ?? null, lastSignedIn: user.lastSignedIn ?? new Date() };
  const updateSet: any = { name: values.name, email: values.email, loginMethod: values.loginMethod, lastSignedIn: values.lastSignedIn };
  if (user.role) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  await db.insert(users).values(values).onConflictDoUpdate({ target: users.openId, set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return mock.users.find(u => u.openId === openId);
  const rows = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return rows[0];
}

export async function getUserByEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const db = await getDb();
  if (!db) return mock.users.find(u => u.email?.toLowerCase() === normalized);
  const rows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalized}`)
    .limit(1);
  return rows[0];
}

export async function isEmailTakenByOther(email: string, excludeUserId: number) {
  const normalized = email.trim().toLowerCase();
  const db = await getDb();
  if (!db) return mock.users.some(u => u.email?.toLowerCase() === normalized && u.id !== excludeUserId);
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(sql`lower(${users.email}) = ${normalized}`, ne(users.id, excludeUserId)))
    .limit(1);
  return Boolean(rows[0]);
}

export async function countUsers() {
  const db = await getDb();
  if (!db) return mock.users.length;
  const rows = await db.select({ id: users.id }).from(users);
  return rows.length;
}

export async function linkGoogleUser(id: number, openId: string, name: string, email: string, role: "admin" | "user") {
  const db = await getDb();
  if (!db) {
    const user = mock.users.find(u => u.id === id);
    if (user) {
      user.openId = openId;
      user.name = name;
      user.email = email;
      user.loginMethod = "google";
      user.role = role;
      user.lastSignedIn = new Date();
      user.updatedAt = new Date();
    }
    return;
  }
  await db.update(users).set({ openId, name, email, loginMethod: "google", role, lastSignedIn: new Date() }).where(eq(users.id, id));
}

export async function createRegistration(values: {
  programId: number;
  firstName: string;
  lastName: string;
  country: string;
  countryCode: string;
  whatsappNumber: string;
  normalizedWhatsapp: string;
  classLevel: string;
  school: string;
  email: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  reviewedAt?: Date | null;
}) {
  const db = await getDb();
  if (!db) {
    const dup = mock.registrations.find(
      r =>
        r.programId === values.programId &&
        (r.email.toLowerCase() === values.email.toLowerCase() || r.normalizedWhatsapp === values.normalizedWhatsapp),
    );
    if (dup) {
      const err: any = new Error("duplicate key value violates unique constraint");
      err.code = "23505";
      throw err;
    }
    const now = new Date();
    const row: Registration = {
      id: mock.genId(),
      programId: values.programId,
      firstName: values.firstName,
      lastName: values.lastName,
      country: values.country,
      countryCode: values.countryCode,
      whatsappNumber: values.whatsappNumber,
      normalizedWhatsapp: values.normalizedWhatsapp,
      classLevel: values.classLevel,
      school: values.school,
      email: values.email,
      status: values.status,
      createdAt: now,
      updatedAt: now,
      reviewedAt: values.reviewedAt ?? null,
      reviewedBy: null,
      rejectionReason: null,
    };
    mock.registrations.push(row);
    return { id: row.id };
  }
  const rows = await db.insert(registrations).values(values).returning({ id: registrations.id });
  return rows[0];
}

export async function updateRegistrationReview(id: number, status: "ACCEPTED" | "REJECTED", reviewedBy: number, rejectionReason: string | null) {
  const db = await getDb();
  if (!db) {
    const row = mock.registrations.find(r => r.id === id && r.status === "PENDING");
    if (row) {
      row.status = status;
      row.reviewedAt = new Date();
      row.reviewedBy = reviewedBy;
      row.rejectionReason = rejectionReason;
      row.updatedAt = new Date();
    }
    return;
  }
  await db
    .update(registrations)
    .set({ status, reviewedAt: new Date(), reviewedBy, rejectionReason })
    .where(and(eq(registrations.id, id), eq(registrations.status, "PENDING")));
}

export async function listRegistrations(filter?: { status?: "PENDING" | "ACCEPTED" | "REJECTED"; search?: string; programId?: number }) {
  const db = await getDb();
  if (!db) {
    return mock.registrations
      .filter(r => {
        if (filter?.programId && r.programId !== filter.programId) return false;
        if (filter?.status && r.status !== filter.status) return false;
        return matchesSearch([r.firstName, r.lastName, r.email, r.school, r.normalizedWhatsapp], filter?.search);
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 250)
      .map(r => ({ ...r, programTitle: mock.programs.find(p => p.id === r.programId)?.title ?? null }));
  }
  const conditions: any[] = [];
  if (filter?.programId) conditions.push(eq(registrations.programId, filter.programId));
  if (filter?.status) conditions.push(eq(registrations.status, filter.status));
  if (filter?.search) {
    const q = `%${filter.search}%`;
    conditions.push(or(ilike(registrations.firstName, q), ilike(registrations.lastName, q), ilike(registrations.email, q), ilike(registrations.school, q), ilike(registrations.normalizedWhatsapp, q)));
  }
  const rows = await db
    .select({ reg: registrations, programTitle: programs.title })
    .from(registrations)
    .leftJoin(programs, eq(registrations.programId, programs.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(registrations.createdAt))
    .limit(250);
  return rows.map(r => ({ ...r.reg, programTitle: r.programTitle }));
}

export async function getRegistration(id: number) {
  const db = await getDb();
  if (!db) return mock.registrations.find(r => r.id === id);
  const rows = await db.select().from(registrations).where(eq(registrations.id, id)).limit(1);
  return rows[0];
}

export async function deleteRegistration(id: number) {
  const db = await getDb();
  if (!db) {
    const idx = mock.registrations.findIndex(r => r.id === id);
    if (idx === -1) return false;
    mock.emailLogs = mock.emailLogs.filter(e => e.registrationId !== id);
    mock.notifications = mock.notifications.filter(n => n.registrationId !== id);
    mock.auditLogs = mock.auditLogs.filter(a => a.registrationId !== id);
    mock.scheduledEmailDeliveries = mock.scheduledEmailDeliveries.filter(d => d.registrationId !== id);
    mock.registrations.splice(idx, 1);
    return true;
  }
  const existing = await getRegistration(id);
  if (!existing) return false;
  await db.transaction(async tx => {
    await tx.delete(emailLogs).where(eq(emailLogs.registrationId, id));
    await tx.delete(notifications).where(eq(notifications.registrationId, id));
    await tx.delete(auditLogs).where(eq(auditLogs.registrationId, id));
    await tx.delete(registrations).where(eq(registrations.id, id));
  });
  return true;
}

export async function getStats() {
  const db = await getDb();
  const rows = db ? await db.select().from(registrations) : mock.registrations;
  const now = Date.now(), day = 86400000;
  const group = (key: "country" | "classLevel" | "school") =>
    Object.entries(
      rows.reduce<Record<string, number>>((a, r) => {
        a[r[key]] = (a[r[key]] || 0) + 1;
        return a;
      }, {}),
    )
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  return {
    total: rows.length,
    pending: rows.filter(r => r.status === "PENDING").length,
    accepted: rows.filter(r => r.status === "ACCEPTED").length,
    rejected: rows.filter(r => r.status === "REJECTED").length,
    today: rows.filter(r => now - r.createdAt.getTime() < day).length,
    week: rows.filter(r => now - r.createdAt.getTime() < day * 7).length,
    month: rows.filter(r => now - r.createdAt.getTime() < day * 30).length,
    byCountry: group("country"),
    byClass: group("classLevel"),
    bySchool: group("school"),
  };
}

export async function getConfig() {
  const db = await getDb();
  if (!db) {
    const templates = [...mock.emailTemplates].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return {
      config: mock.emailConfig[0],
      template: templates.find(t => t.category === "ACCEPTANCE"),
      generalTemplate: templates.find(t => t.category === "GENERAL"),
      preferences: mock.notificationPreferences[0],
    };
  }
  const configs = await db.select().from(emailConfig).limit(1);
  const templates = await db.select().from(emailTemplates).orderBy(desc(emailTemplates.updatedAt));
  const prefs = await db.select().from(notificationPreferences).limit(1);
  return {
    config: configs[0],
    template: templates.find(t => t.category === "ACCEPTANCE"),
    generalTemplate: templates.find(t => t.category === "GENERAL"),
    preferences: prefs[0],
  };
}

export async function ensureDefaults() {
  const db = await getDb();
  if (!db) {
    if (!mock.emailTemplates.length) {
      mock.emailTemplates.push({
        id: mock.genId(),
        category: "ACCEPTANCE",
        subject: DEFAULT_SUBJECT,
        body: DEFAULT_BODY,
        htmlBody: DEFAULT_HTML(DEFAULT_BODY.replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>")),
        groupLink: DEFAULT_GROUP_LINK,
        channelLink: DEFAULT_CHANNEL_LINK,
        updatedBy: null,
        updatedAt: new Date(),
      });
    }
    if (!mock.notificationPreferences.length) {
      mock.notificationPreferences.push({
        id: mock.genId(),
        masterEnabled: true,
        newRegistration: true,
        emailFailure: true,
        adminEvents: true,
        updatedBy: null,
        updatedAt: new Date(),
      });
    }
    return;
  }
  const templates = await db.select().from(emailTemplates).limit(1);
  if (!templates.length) {
    await db.insert(emailTemplates).values({
      category: "ACCEPTANCE",
      subject: DEFAULT_SUBJECT,
      body: DEFAULT_BODY,
      htmlBody: DEFAULT_HTML(DEFAULT_BODY.replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>")),
      groupLink: DEFAULT_GROUP_LINK,
      channelLink: DEFAULT_CHANNEL_LINK,
    });
  }
  const seeded = await db.select().from(emailTemplates).where(eq(emailTemplates.category, "ACCEPTANCE")).limit(1);
  if (seeded[0] && !seeded[0].body) {
    await db
      .update(emailTemplates)
      .set({
        subject: DEFAULT_SUBJECT,
        body: DEFAULT_BODY,
        htmlBody: DEFAULT_HTML(DEFAULT_BODY.replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>")),
        groupLink: DEFAULT_GROUP_LINK,
        channelLink: DEFAULT_CHANNEL_LINK,
      })
      .where(eq(emailTemplates.id, seeded[0].id));
  }
  const prefs = await db.select().from(notificationPreferences).limit(1);
  if (!prefs.length) await db.insert(notificationPreferences).values({ masterEnabled: true, newRegistration: true, emailFailure: true, adminEvents: true });
}

export async function createAudit(action: string, adminId: number, registrationId?: number) {
  const db = await getDb();
  if (!db) {
    mock.auditLogs.push({ id: mock.genId(), action, adminId, registrationId: registrationId ?? null, createdAt: new Date() });
    return;
  }
  await db.insert(auditLogs).values({ action, adminId, registrationId });
}

export async function createNotification(title: string, body: string, registrationId?: number, kind: "newRegistration" | "emailFailure" | "adminEvents" = "adminEvents") {
  const db = await getDb();
  if (!db) {
    const p = mock.notificationPreferences[0];
    if (p && !p.masterEnabled) return;
    if (p && kind === "newRegistration" && !p.newRegistration) return;
    if (p && kind === "emailFailure" && !p.emailFailure) return;
    if (p && kind === "adminEvents" && !p.adminEvents) return;
    mock.notifications.push({ id: mock.genId(), title, body, registrationId: registrationId ?? null, createdAt: new Date(), readAt: null });
    return;
  }
  const rows = await db.select().from(notificationPreferences).limit(1);
  const p = rows[0];
  if (p && !p.masterEnabled) return;
  if (p && kind === "newRegistration" && !p.newRegistration) return;
  if (p && kind === "emailFailure" && !p.emailFailure) return;
  if (p && kind === "adminEvents" && !p.adminEvents) return;
  await db.insert(notifications).values({ title, body, registrationId });
}

export async function createEmailLog(values: any) {
  const db = await getDb();
  if (!db) {
    const row: EmailLogRow = {
      id: mock.genId(),
      recipient: values.recipient,
      emailType: values.emailType,
      subject: values.subject ?? null,
      registrationId: values.registrationId ?? null,
      status: values.status,
      failureReason: values.failureReason ?? null,
      providerMessageId: values.providerMessageId ?? null,
      idempotencyKey: values.idempotencyKey ?? null,
      retryOf: values.retryOf ?? null,
      sentBy: values.sentBy ?? null,
      createdAt: new Date(),
    };
    mock.emailLogs.push(row);
    return row;
  }
  return db.insert(emailLogs).values(values);
}

export async function insertEmailLog(values: any) {
  const db = await getDb();
  if (!db) {
    const row = (await createEmailLog(values)) as EmailLogRow;
    return row.id;
  }
  const inserted = await db.insert(emailLogs).values(values).returning({ id: emailLogs.id });
  return inserted[0]?.id;
}

export async function findSentEmailByIdempotencyKey(idempotencyKey: string) {
  const db = await getDb();
  if (!db) {
    return mock.emailLogs.find(e => e.idempotencyKey === idempotencyKey && e.status === "SENT");
  }
  const rows = await db
    .select()
    .from(emailLogs)
    .where(and(eq(emailLogs.idempotencyKey, idempotencyKey), eq(emailLogs.status, "SENT")))
    .limit(1);
  return rows[0];
}

export async function getEmailLogById(logId: number) {
  const db = await getDb();
  if (!db) return mock.emailLogs.find(e => e.id === logId);
  const rows = await db.select().from(emailLogs).where(eq(emailLogs.id, logId)).limit(1);
  return rows[0];
}

export async function listEmailLogs(limit: number) {
  const db = await getDb();
  if (!db) return [...mock.emailLogs].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
  return db.select().from(emailLogs).orderBy(desc(emailLogs.createdAt)).limit(limit);
}

export async function updateEmailLog(id: number, values: any) {
  const db = await getDb();
  if (!db) {
    const row = mock.emailLogs.find(e => e.id === id);
    if (row) Object.assign(row, values);
    return;
  }
  await db.update(emailLogs).set(values).where(eq(emailLogs.id, id));
}

export async function getEmailMedia(templateId?: number) {
  const db = await getDb();
  if (!db) return mock.emailMedia.filter(m => !templateId || m.templateId === templateId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return db.select().from(emailMedia).where(templateId ? eq(emailMedia.templateId, templateId) : undefined).orderBy(emailMedia.createdAt);
}

export async function getEmailMediaByIds(ids: number[]) {
  if (!ids.length) return [];
  const db = await getDb();
  if (!db) return mock.emailMedia.filter(m => ids.includes(m.id));
  return db.select().from(emailMedia).where(inArray(emailMedia.id, ids));
}

export async function createEmailMedia(values: typeof emailMedia.$inferInsert) {
  const db = await getDb();
  if (!db) {
    const row: EmailMediaRow = {
      id: mock.genId(),
      templateId: values.templateId ?? null,
      fileKey: values.fileKey,
      fileUrl: values.fileUrl,
      filename: values.filename,
      mimeType: values.mimeType,
      contentId: values.contentId ?? null,
      placement: values.placement,
      createdBy: values.createdBy,
      createdAt: new Date(),
    };
    mock.emailMedia.push(row);
    return row;
  }
  const rows = await db.insert(emailMedia).values(values).returning();
  return rows[0];
}

export async function saveEmailTemplate(values: { category: "ACCEPTANCE" | "GENERAL"; subject: string; body: string; htmlBody?: string; groupLink?: string; channelLink?: string; updatedBy: number }) {
  const safeValues = {
    ...values,
    htmlBody: values.htmlBody !== undefined ? sanitizeEmailHtml(values.htmlBody) : undefined,
  };
  const db = await getDb();
  if (!db) {
    const existing = mock.emailTemplates.find(t => t.category === safeValues.category);
    if (existing) {
      Object.assign(existing, safeValues, { updatedAt: new Date() });
    } else {
      mock.emailTemplates.push({
        id: mock.genId(),
        category: safeValues.category,
        subject: safeValues.subject,
        body: safeValues.body,
        htmlBody: safeValues.htmlBody ?? null,
        groupLink: safeValues.groupLink ?? null,
        channelLink: safeValues.channelLink ?? null,
        updatedBy: safeValues.updatedBy,
        updatedAt: new Date(),
      });
    }
    return;
  }
  const existing = await db.select().from(emailTemplates).where(eq(emailTemplates.category, safeValues.category)).limit(1);
  if (existing[0]) await db.update(emailTemplates).set({ ...safeValues, updatedAt: new Date() }).where(eq(emailTemplates.id, existing[0].id));
  else await db.insert(emailTemplates).values(safeValues);
}

export async function saveEmailConfig(values: { senderName: string; senderEmail: string; replyTo?: string; enabled: boolean; updatedBy: number }) {
  const db = await getDb();
  if (!db) {
    const existing = mock.emailConfig[0];
    if (existing) {
      Object.assign(existing, values, { replyTo: values.replyTo ?? null, updatedAt: new Date() });
    } else {
      mock.emailConfig.push({
        id: mock.genId(),
        senderName: values.senderName,
        senderEmail: values.senderEmail,
        replyTo: values.replyTo ?? null,
        gmailClientIdEncrypted: null,
        gmailClientSecretEncrypted: null,
        gmailRefreshTokenEncrypted: null,
        enabled: values.enabled,
        updatedBy: values.updatedBy,
        updatedAt: new Date(),
      });
    }
    return;
  }
  const existing = await db.select().from(emailConfig).limit(1);
  if (existing[0]) await db.update(emailConfig).set({ ...values, updatedAt: new Date() }).where(eq(emailConfig.id, existing[0].id));
  else await db.insert(emailConfig).values(values);
}

export async function getNotificationPreferences() {
  const db = await getDb();
  await ensureDefaults();
  if (!db) return mock.notificationPreferences[0];
  const rows = await db.select().from(notificationPreferences).limit(1);
  return rows[0];
}

export async function saveNotificationPreferences(values: { masterEnabled: boolean; newRegistration: boolean; emailFailure: boolean; adminEvents: boolean; updatedBy: number }) {
  const db = await getDb();
  if (!db) {
    const existing = mock.notificationPreferences[0];
    if (existing) Object.assign(existing, values, { updatedAt: new Date() });
    else mock.notificationPreferences.push({ id: mock.genId(), ...values, updatedAt: new Date() });
    return;
  }
  const existing = await db.select().from(notificationPreferences).limit(1);
  if (existing[0]) await db.update(notificationPreferences).set({ ...values, updatedAt: new Date() }).where(eq(notificationPreferences.id, existing[0].id));
  else await db.insert(notificationPreferences).values(values);
}

export async function listNotifications() {
  const db = await getDb();
  if (!db) return [...mock.notifications].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50);
  return db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(50);
}

export async function createLocalUser(values: { openId: string; name: string; email: string; passwordHash: string; role?: "user" | "admin" }) {
  const db = await getDb();
  if (!db) {
    const now = new Date();
    const row: User = {
      id: mock.genId(),
      openId: values.openId,
      name: values.name,
      email: values.email,
      passwordHash: values.passwordHash,
      loginMethod: "local",
      role: values.role ?? "user",
      createdAt: now,
      updatedAt: now,
      lastSignedIn: now,
    };
    mock.users.push(row);
    return row;
  }
  await db.insert(users).values({ ...values, loginMethod: "local" });
  const rows = await db.select().from(users).where(eq(users.openId, values.openId)).limit(1);
  if (!rows[0]) throw new Error("Unable to create user");
  return rows[0];
}

export async function deleteUser(id: number) {
  const db = await getDb();
  if (!db) {
    mock.users = mock.users.filter(u => u.id !== id);
    return;
  }
  await db.delete(users).where(eq(users.id, id));
}

export async function touchUser(id: number) {
  const db = await getDb();
  if (!db) {
    const user = mock.users.find(u => u.id === id);
    if (user) user.lastSignedIn = new Date();
    return;
  }
  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, id));
}

export async function updateLocalAccount(id: number, values: { name?: string; email?: string; passwordHash?: string }) {
  const db = await getDb();
  if (!db) {
    const user = mock.users.find(u => u.id === id);
    if (!user) return undefined;
    Object.assign(user, values, { updatedAt: new Date() });
    return user;
  }
  await db.update(users).set(values).where(eq(users.id, id));
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0];
}

export async function listAdmins() {
  const db = await getDb();
  if (!db) {
    return mock.users
      .filter(u => u.role === "admin")
      .sort((a, b) => b.lastSignedIn.getTime() - a.lastSignedIn.getTime())
      .map(({ id, name, email, loginMethod, createdAt, lastSignedIn }) => ({ id, name, email, loginMethod, createdAt, lastSignedIn }));
  }
  return db
    .select({ id: users.id, name: users.name, email: users.email, loginMethod: users.loginMethod, createdAt: users.createdAt, lastSignedIn: users.lastSignedIn })
    .from(users)
    .where(eq(users.role, "admin"))
    .orderBy(desc(users.lastSignedIn));
}

export async function dismissAdmin(id: number) {
  const db = await getDb();
  if (!db) {
    const user = mock.users.find(u => u.id === id && u.role === "admin");
    if (user) user.role = "user";
    return;
  }
  await db.update(users).set({ role: "user" }).where(and(eq(users.id, id), eq(users.role, "admin")));
}

export async function createAdminInvite(tokenHash: string, createdBy: number, expiresAt: Date) {
  const db = await getDb();
  if (!db) {
    mock.adminInvites.push({ id: mock.genId(), tokenHash, createdBy, createdAt: new Date(), expiresAt, usedAt: null, usedBy: null, revokedAt: null });
    return;
  }
  await db.insert(adminInvites).values({ tokenHash, createdBy, expiresAt });
}

export async function listAdminInvites() {
  const db = await getDb();
  if (!db) {
    return [...mock.adminInvites]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 100)
      .map(({ id, createdAt, expiresAt, usedAt, revokedAt }) => ({ id, createdAt, expiresAt, usedAt, revokedAt }));
  }
  return db
    .select({ id: adminInvites.id, createdAt: adminInvites.createdAt, expiresAt: adminInvites.expiresAt, usedAt: adminInvites.usedAt, revokedAt: adminInvites.revokedAt })
    .from(adminInvites)
    .orderBy(desc(adminInvites.createdAt))
    .limit(100);
}

export async function revokeAdminInvite(id: number) {
  const db = await getDb();
  if (!db) {
    const row = mock.adminInvites.find(i => i.id === id && !i.usedAt && !i.revokedAt);
    if (row) row.revokedAt = new Date();
    return;
  }
  await db.update(adminInvites).set({ revokedAt: new Date() }).where(and(eq(adminInvites.id, id), isNull(adminInvites.usedAt), isNull(adminInvites.revokedAt)));
}

export async function deleteAdminInvite(id: number) {
  const db = await getDb();
  if (!db) {
    mock.adminInvites = mock.adminInvites.filter(i => i.id !== id);
    return;
  }
  await db.delete(adminInvites).where(eq(adminInvites.id, id));
}

export type InviteValidationResult =
  | { valid: true }
  | { valid: false; reason: "invalid" | "used" | "revoked" | "expired" };

function hashInviteToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function validateAdminInviteToken(token: string): Promise<InviteValidationResult> {
  if (!token || token.length < 32 || token.length > 128) {
    return { valid: false, reason: "invalid" };
  }
  const db = await getDb();
  const tokenHash = hashInviteToken(token);
  const now = new Date();
  const row = !db
    ? mock.adminInvites.find(i => i.tokenHash === tokenHash)
    : (await db.select().from(adminInvites).where(eq(adminInvites.tokenHash, tokenHash)).limit(1))[0];
  if (!row) return { valid: false, reason: "invalid" };
  if (row.usedAt) return { valid: false, reason: "used" };
  if (row.revokedAt) return { valid: false, reason: "revoked" };
  if (row.expiresAt <= now) return { valid: false, reason: "expired" };
  return { valid: true };
}

export async function consumeAdminInvite(token: string, userId: number) {
  const db = await getDb();
  const tokenHash = hashInviteToken(token);
  const now = new Date();
  if (!db) {
    const user = mock.users.find(u => u.id === userId);
    if (!user) return false;
    const row = mock.adminInvites.find(i => i.tokenHash === tokenHash && !i.usedAt && !i.revokedAt && i.expiresAt > now);
    if (!row) return false;
    row.usedAt = now;
    row.usedBy = userId;
    user.role = "admin";
    return true;
  }
  return db.transaction(async tx => {
    const claimed = await tx
      .update(adminInvites)
      .set({ usedAt: now, usedBy: userId })
      .where(and(eq(adminInvites.tokenHash, tokenHash), isNull(adminInvites.usedAt), isNull(adminInvites.revokedAt), gt(adminInvites.expiresAt, now)))
      .returning({ id: adminInvites.id });
    if (!claimed[0]) return false;
    const promoted = await tx.update(users).set({ role: "admin" }).where(eq(users.id, userId)).returning({ id: users.id });
    if (!promoted[0]) {
      throw new Error("USER_NOT_FOUND");
    }
    return true;
  });
}

export async function signupWithAdminInvite(values: {
  openId: string;
  name: string;
  email: string;
  passwordHash: string;
  inviteToken: string;
}): Promise<{ ok: true; user: User } | { ok: false; code: "EMAIL_EXISTS" | "INVALID_INVITE" }> {
  const db = await getDb();
  const email = values.email.trim().toLowerCase();
  const tokenHash = hashInviteToken(values.inviteToken);
  const now = new Date();

  if (!db) {
    if (mock.users.some(u => u.email?.toLowerCase() === email)) {
      return { ok: false, code: "EMAIL_EXISTS" };
    }
    const invite = mock.adminInvites.find(i => i.tokenHash === tokenHash && !i.usedAt && !i.revokedAt && i.expiresAt > now);
    if (!invite) {
      return { ok: false, code: "INVALID_INVITE" };
    }
    const user: User = {
      id: mock.genId(),
      openId: values.openId,
      name: values.name,
      email,
      passwordHash: values.passwordHash,
      loginMethod: "local",
      role: "admin",
      createdAt: now,
      updatedAt: now,
      lastSignedIn: now,
    };
    invite.usedAt = now;
    invite.usedBy = user.id;
    mock.users.push(user);
    return { ok: true, user };
  }

  return db.transaction(async tx => {
    const existing = await tx
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1);
    if (existing[0]) {
      return { ok: false, code: "EMAIL_EXISTS" } as const;
    }

    const inserted = await tx
      .insert(users)
      .values({
        openId: values.openId,
        name: values.name,
        email,
        passwordHash: values.passwordHash,
        loginMethod: "local",
        role: "admin",
      })
      .returning();
    const createdUser = inserted[0];
    if (!createdUser) {
      throw new Error("Unable to create user");
    }

    const claimed = await tx
      .update(adminInvites)
      .set({ usedAt: now, usedBy: createdUser.id })
      .where(and(eq(adminInvites.tokenHash, tokenHash), isNull(adminInvites.usedAt), isNull(adminInvites.revokedAt), gt(adminInvites.expiresAt, now)))
      .returning({ id: adminInvites.id });

    if (!claimed[0]) {
      await tx.delete(users).where(eq(users.id, createdUser.id));
      return { ok: false, code: "INVALID_INVITE" } as const;
    }

    return { ok: true, user: createdUser } as const;
  });
}

// --- Programs / Webinars / Speakers (PRD Phase 1 + 2) ---
type ProgramType = typeof programs.$inferSelect["type"];
type ProgramStatus = typeof programs.$inferSelect["status"];
const publishedCondition = () => and(isNotNull(programs.publishedAt), isNull(programs.archivedAt));

export async function listPrograms(opts?: { publishedOnly?: boolean; type?: ProgramType; status?: ProgramStatus }) {
  const db = await getDb();
  if (!db) {
    return mock.programs
      .filter(p => {
        if (opts?.publishedOnly && (!p.publishedAt || p.archivedAt)) return false;
        if (opts?.type && p.type !== opts.type) return false;
        if (opts?.status && p.status !== opts.status) return false;
        return true;
      })
      .sort((a, b) => {
        const at = a.startAt ? a.startAt.getTime() : -1;
        const bt = b.startAt ? b.startAt.getTime() : -1;
        if (bt !== at) return bt - at;
        return b.id - a.id;
      });
  }
  const conditions: any[] = [];
  if (opts?.publishedOnly) conditions.push(publishedCondition());
  if (opts?.type) conditions.push(eq(programs.type, opts.type));
  if (opts?.status) conditions.push(eq(programs.status, opts.status));
  return db.select().from(programs).where(conditions.length ? and(...conditions) : undefined).orderBy(sql`${programs.startAt} desc nulls last`, desc(programs.id));
}

export async function getProgramBySlug(slug: string, opts?: { publishedOnly?: boolean }) {
  const db = await getDb();
  if (!db) {
    return (
      mock.programs.find(p => p.slug === slug && (!opts?.publishedOnly || (p.publishedAt && !p.archivedAt))) ?? null
    );
  }
  const rows = await db
    .select()
    .from(programs)
    .where(opts?.publishedOnly ? and(eq(programs.slug, slug), publishedCondition()) : eq(programs.slug, slug))
    .limit(1);
  return rows[0] ?? null;
}

export async function getProgramById(id: number, opts?: { publishedOnly?: boolean }) {
  const db = await getDb();
  if (!db) {
    return (
      mock.programs.find(p => p.id === id && (!opts?.publishedOnly || (p.publishedAt && !p.archivedAt))) ?? null
    );
  }
  const rows = await db
    .select()
    .from(programs)
    .where(opts?.publishedOnly ? and(eq(programs.id, id), publishedCondition()) : eq(programs.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function createProgram(values: InsertProgram) {
  const db = await getDb();
  if (!db) {
    if (mock.programs.some(p => p.slug === values.slug)) {
      const err: any = new Error("duplicate key value violates unique constraint");
      err.code = "23505";
      throw err;
    }
    const now = new Date();
    const row: Program = {
      id: mock.genId(),
      slug: values.slug,
      title: values.title,
      shortDescription: values.shortDescription ?? null,
      fullDescription: values.fullDescription ?? null,
      coverImageUrl: values.coverImageUrl ?? null,
      type: values.type ?? "OTHER",
      status: values.status ?? "UPCOMING",
      startAt: values.startAt ?? null,
      durationMinutes: values.durationMinutes ?? null,
      locationOrPlatform: values.locationOrPlatform ?? null,
      whatParticipantsWillLearn: values.whatParticipantsWillLearn ?? null,
      whoItsFor: values.whoItsFor ?? null,
      registrationEnabled: values.registrationEnabled ?? true,
      registrationDeadline: values.registrationDeadline ?? null,
      registrationCtaLabel: values.registrationCtaLabel ?? null,
      additionalResources: values.additionalResources ?? null,
      whatsappLinkOverride: values.whatsappLinkOverride ?? null,
      telegramLinkOverride: values.telegramLinkOverride ?? null,
      takeawayCourseTitle: values.takeawayCourseTitle ?? null,
      takeawayCourseUrl: values.takeawayCourseUrl ?? null,
      seoTitle: values.seoTitle ?? null,
      seoDescription: values.seoDescription ?? null,
      seoImageUrl: values.seoImageUrl ?? null,
      publishedAt: values.publishedAt ?? null,
      archivedAt: values.archivedAt ?? null,
      createdBy: values.createdBy ?? null,
      createdAt: now,
      updatedBy: values.updatedBy ?? null,
      updatedAt: now,
    };
    mock.programs.push(row);
    return row;
  }
  const rows = await db.insert(programs).values(values).returning();
  return rows[0];
}

export async function updateProgram(id: number, values: Partial<InsertProgram>) {
  const db = await getDb();
  if (!db) {
    const row = mock.programs.find(p => p.id === id);
    if (!row) return undefined as unknown as Program;
    if (values.slug && mock.programs.some(p => p.slug === values.slug && p.id !== id)) {
      const err: any = new Error("duplicate key value violates unique constraint");
      err.code = "23505";
      throw err;
    }
    Object.assign(row, values, { updatedAt: new Date() });
    return row;
  }
  const rows = await db.update(programs).set({ ...values, updatedAt: new Date() }).where(eq(programs.id, id)).returning();
  return rows[0];
}

export async function archiveProgram(id: number) {
  const db = await getDb();
  if (!db) {
    const row = mock.programs.find(p => p.id === id);
    if (row) {
      row.archivedAt = new Date();
      row.updatedAt = new Date();
    }
    return;
  }
  await db.update(programs).set({ archivedAt: new Date(), updatedAt: new Date() }).where(eq(programs.id, id));
}

export async function getProgramWebinarDetails(programId: number) {
  const db = await getDb();
  if (!db) return mock.programWebinarDetails.find(w => w.programId === programId) ?? null;
  const rows = await db.select().from(programWebinarDetails).where(eq(programWebinarDetails.programId, programId)).limit(1);
  return rows[0] ?? null;
}

export async function upsertProgramWebinarDetails(programId: number, values: { subtitle?: string | null; joinLink?: string | null; recordingUrl?: string | null; highlights?: string | null }) {
  const db = await getDb();
  if (!db) {
    const existing = mock.programWebinarDetails.find(w => w.programId === programId);
    if (existing) {
      Object.assign(existing, values);
    } else {
      mock.programWebinarDetails.push({
        id: mock.genId(),
        programId,
        subtitle: values.subtitle ?? null,
        joinLink: values.joinLink ?? null,
        recordingUrl: values.recordingUrl ?? null,
        highlights: values.highlights ?? null,
      });
    }
    return;
  }
  await db.insert(programWebinarDetails).values({ programId, ...values }).onConflictDoUpdate({ target: programWebinarDetails.programId, set: values });
}

export async function getProgramSpeakers(programId: number) {
  const db = await getDb();
  if (!db) {
    return mock.programSpeakers
      .filter(ps => ps.programId === programId)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map(link => ({ ...link, speaker: mock.speakers.find(s => s.id === link.speakerId) ?? null }));
  }
  const links = await db.select().from(programSpeakers).where(eq(programSpeakers.programId, programId)).orderBy(programSpeakers.displayOrder);
  if (!links.length) return [];
  const found = await db.select().from(speakers).where(inArray(speakers.id, links.map(l => l.speakerId)));
  return links.map(link => ({ ...link, speaker: found.find(s => s.id === link.speakerId) ?? null }));
}

export async function setProgramSpeakers(programId: number, entries: { speakerId: number; topic?: string; displayOrder?: number }[]) {
  const db = await getDb();
  if (!db) {
    mock.programSpeakers = mock.programSpeakers.filter(ps => ps.programId !== programId);
    entries.forEach((e, i) => {
      mock.programSpeakers.push({
        id: mock.genId(),
        programId,
        speakerId: e.speakerId,
        topic: e.topic ?? null,
        displayOrder: e.displayOrder ?? i,
      });
    });
    return;
  }
  await db.transaction(async tx => {
    await tx.delete(programSpeakers).where(eq(programSpeakers.programId, programId));
    if (entries.length) await tx.insert(programSpeakers).values(entries.map((e, i) => ({ programId, speakerId: e.speakerId, topic: e.topic, displayOrder: e.displayOrder ?? i })));
  });
}

export async function listSpeakers() {
  const db = await getDb();
  if (!db) return [...mock.speakers].sort((a, b) => a.name.localeCompare(b.name));
  return db.select().from(speakers).orderBy(speakers.name);
}

export async function createSpeaker(values: { name: string; photoUrl?: string; role?: string; bio?: string; socialLinks?: string; website?: string }) {
  const db = await getDb();
  if (!db) {
    const now = new Date();
    const row: Speaker = {
      id: mock.genId(),
      name: values.name,
      photoUrl: values.photoUrl ?? null,
      role: values.role ?? null,
      bio: values.bio ?? null,
      socialLinks: values.socialLinks ?? null,
      website: values.website ?? null,
      createdAt: now,
      updatedAt: now,
    };
    mock.speakers.push(row);
    return row;
  }
  const rows = await db.insert(speakers).values(values).returning();
  return rows[0];
}

export async function updateSpeaker(id: number, values: Partial<{ name: string; photoUrl: string | null; role: string | null; bio: string | null; socialLinks: string | null; website: string | null }>) {
  const db = await getDb();
  if (!db) {
    const row = mock.speakers.find(s => s.id === id);
    if (!row) return undefined as unknown as Speaker;
    Object.assign(row, values, { updatedAt: new Date() });
    return row;
  }
  const rows = await db.update(speakers).set({ ...values, updatedAt: new Date() }).where(eq(speakers.id, id)).returning();
  return rows[0];
}

export async function deleteSpeaker(id: number) {
  const db = await getDb();
  if (!db) {
    mock.programSpeakers = mock.programSpeakers.filter(ps => ps.speakerId !== id);
    mock.speakers = mock.speakers.filter(s => s.id !== id);
    return;
  }
  await db.transaction(async tx => {
    await tx.delete(programSpeakers).where(eq(programSpeakers.speakerId, id));
    await tx.delete(speakers).where(eq(speakers.id, id));
  });
}

export async function listCommunityLinks(opts?: { activeOnly?: boolean }) {
  const db = await getDb();
  if (!db) {
    return mock.communityLinks
      .filter(l => !opts?.activeOnly || l.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
  }
  return db
    .select()
    .from(communityLinks)
    .where(opts?.activeOnly ? eq(communityLinks.isActive, true) : undefined)
    .orderBy(communityLinks.displayOrder, communityLinks.id);
}

export async function upsertCommunityLink(values: { key: string; label: string; platform: string; url: string; description?: string; isActive?: boolean; displayOrder?: number; updatedBy?: number }) {
  const db = await getDb();
  if (!db) {
    const existing = mock.communityLinks.find(l => l.key === values.key);
    if (existing) {
      Object.assign(existing, values, { updatedAt: new Date() });
    } else {
      mock.communityLinks.push({
        id: mock.genId(),
        key: values.key,
        label: values.label,
        platform: values.platform,
        url: values.url,
        description: values.description ?? null,
        isActive: values.isActive ?? true,
        displayOrder: values.displayOrder ?? 0,
        updatedBy: values.updatedBy ?? null,
        updatedAt: new Date(),
      });
    }
    return;
  }
  const { key, ...rest } = values;
  await db.insert(communityLinks).values(values).onConflictDoUpdate({ target: communityLinks.key, set: { ...rest, updatedAt: new Date() } });
}

export async function deleteCommunityLink(key: string) {
  const db = await getDb();
  if (!db) {
    mock.communityLinks = mock.communityLinks.filter(l => l.key !== key);
    return;
  }
  await db.delete(communityLinks).where(eq(communityLinks.key, key));
}

export async function getSiteSettings() {
  const db = await getDb();
  if (!db) {
    if (!mock.siteSettings[0]) {
      mock.siteSettings.push({ id: 1, featuredProgramId: null, heroHeadline: null, heroSubheadline: null, aboutShortText: null, updatedBy: null, updatedAt: new Date() });
    }
    return mock.siteSettings[0];
  }
  const rows = await db.select().from(siteSettings).limit(1);
  if (rows[0]) return rows[0];
  await db.insert(siteSettings).values({});
  const seeded = await db.select().from(siteSettings).limit(1);
  return seeded[0] ?? null;
}

export async function updateSiteSettings(values: Partial<{ featuredProgramId: number | null; heroHeadline: string; heroSubheadline: string; aboutShortText: string; updatedBy: number }>) {
  const db = await getDb();
  const current = await getSiteSettings();
  if (!db) {
    if (!current) return null as unknown as SiteSettingsRow;
    Object.assign(current, values, { updatedAt: new Date() });
    return current;
  }
  if (!current) throw new Error("Database unavailable");
  const rows = await db.update(siteSettings).set({ ...values, updatedAt: new Date() }).where(eq(siteSettings.id, current.id)).returning();
  return rows[0];
}

// Public bundle for /programs/:slug — only published, non-archived programs.
export async function getPublicProgramBundle(slug: string) {
  const program = await getProgramBySlug(slug, { publishedOnly: true });
  if (!program) return null;
  const [webinar, speakerRows, links] = await Promise.all([getProgramWebinarDetails(program.id), getProgramSpeakers(program.id), listCommunityLinks({ activeOnly: true })]);
  return { program, webinar, speakers: speakerRows, links };
}

// --- Partnership requests, contact submissions, registration export (PRD Phase 4) ---
type PartnershipStatus = typeof partnershipRequests.$inferSelect["status"];
type ContactStatus = typeof contactSubmissions.$inferSelect["status"];

export async function recentSubmissionCount(kind: "partnership" | "contact", email: string, withinMinutes = 60) {
  const db = await getDb();
  const since = new Date(Date.now() - withinMinutes * 60_000);
  if (!db) {
    const list = kind === "partnership" ? mock.partnershipRequests : mock.contactSubmissions;
    return list.filter(item => item.email.toLowerCase() === email.toLowerCase() && item.createdAt > since).length;
  }
  const t = kind === "partnership" ? partnershipRequests : contactSubmissions;
  const rows = await db.select({ n: sql<number>`count(*)::int` }).from(t).where(and(eq(t.email, email), gt(t.createdAt, since)));
  return rows[0]?.n ?? 0;
}

export async function createPartnershipRequest(values: InsertPartnershipRequest) {
  const db = await getDb();
  if (!db) {
    const now = new Date();
    const row: PartnershipRow = {
      id: mock.genId(),
      fullName: values.fullName,
      email: values.email,
      organization: values.organization ?? null,
      phone: values.phone ?? null,
      partnershipType: values.partnershipType,
      message: values.message,
      link: values.link ?? null,
      status: "NEW",
      adminNotes: null,
      createdAt: now,
      updatedAt: now,
    };
    mock.partnershipRequests.push(row);
    return row;
  }
  const rows = await db.insert(partnershipRequests).values(values).returning();
  return rows[0];
}

export async function listPartnershipRequests(filter?: { status?: PartnershipStatus; search?: string }) {
  const db = await getDb();
  if (!db) {
    return mock.partnershipRequests
      .filter(p => (!filter?.status || p.status === filter.status) && matchesSearch([p.fullName, p.email, p.organization, p.message], filter?.search))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 250);
  }
  const c: any[] = [];
  if (filter?.status) c.push(eq(partnershipRequests.status, filter.status));
  if (filter?.search) {
    const s = `%${filter.search}%`;
    c.push(or(ilike(partnershipRequests.fullName, s), ilike(partnershipRequests.email, s), ilike(partnershipRequests.organization, s), ilike(partnershipRequests.message, s)));
  }
  return db.select().from(partnershipRequests).where(c.length ? and(...c) : undefined).orderBy(desc(partnershipRequests.createdAt)).limit(250);
}

export async function updatePartnershipRequest(id: number, values: { status?: PartnershipStatus; adminNotes?: string | null }) {
  const db = await getDb();
  if (!db) {
    const row = mock.partnershipRequests.find(p => p.id === id);
    if (!row) return undefined as unknown as PartnershipRow;
    Object.assign(row, values, { updatedAt: new Date() });
    return row;
  }
  const rows = await db.update(partnershipRequests).set({ ...values, updatedAt: new Date() }).where(eq(partnershipRequests.id, id)).returning();
  return rows[0];
}

export async function deletePartnershipRequest(id: number) {
  const db = await getDb();
  if (!db) {
    mock.partnershipRequests = mock.partnershipRequests.filter(p => p.id !== id);
    return;
  }
  await db.delete(partnershipRequests).where(eq(partnershipRequests.id, id));
}

export async function createContactSubmission(values: InsertContactSubmission) {
  const db = await getDb();
  if (!db) {
    const now = new Date();
    const row: ContactRow = {
      id: mock.genId(),
      name: values.name,
      email: values.email,
      subject: values.subject,
      message: values.message,
      status: "NEW",
      createdAt: now,
      updatedAt: now,
    };
    mock.contactSubmissions.push(row);
    return row;
  }
  const rows = await db.insert(contactSubmissions).values(values).returning();
  return rows[0];
}

export async function listContactSubmissions(filter?: { status?: ContactStatus; search?: string }) {
  const db = await getDb();
  if (!db) {
    return mock.contactSubmissions
      .filter(c => (!filter?.status || c.status === filter.status) && matchesSearch([c.name, c.email, c.subject, c.message], filter?.search))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 250);
  }
  const c: any[] = [];
  if (filter?.status) c.push(eq(contactSubmissions.status, filter.status));
  if (filter?.search) {
    const s = `%${filter.search}%`;
    c.push(or(ilike(contactSubmissions.name, s), ilike(contactSubmissions.email, s), ilike(contactSubmissions.subject, s), ilike(contactSubmissions.message, s)));
  }
  return db.select().from(contactSubmissions).where(c.length ? and(...c) : undefined).orderBy(desc(contactSubmissions.createdAt)).limit(250);
}

export async function updateContactSubmissionStatus(id: number, status: ContactStatus) {
  const db = await getDb();
  if (!db) {
    const row = mock.contactSubmissions.find(c => c.id === id);
    if (!row) return undefined as unknown as ContactRow;
    row.status = status;
    row.updatedAt = new Date();
    return row;
  }
  const rows = await db.update(contactSubmissions).set({ status, updatedAt: new Date() }).where(eq(contactSubmissions.id, id)).returning();
  return rows[0];
}

export async function deleteContactSubmission(id: number) {
  const db = await getDb();
  if (!db) {
    mock.contactSubmissions = mock.contactSubmissions.filter(c => c.id !== id);
    return;
  }
  await db.delete(contactSubmissions).where(eq(contactSubmissions.id, id));
}

export async function getInboxCounts() {
  const db = await getDb();
  if (!db) {
    return {
      newPartnerships: mock.partnershipRequests.filter(p => p.status === "NEW").length,
      newContacts: mock.contactSubmissions.filter(c => c.status === "NEW").length,
    };
  }
  const [a, b] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(partnershipRequests).where(eq(partnershipRequests.status, "NEW")),
    db.select({ n: sql<number>`count(*)::int` }).from(contactSubmissions).where(eq(contactSubmissions.status, "NEW")),
  ]);
  return { newPartnerships: a[0]?.n ?? 0, newContacts: b[0]?.n ?? 0 };
}

export async function listRegistrationsForExport(filter?: { status?: "PENDING" | "ACCEPTED" | "REJECTED"; search?: string; programId?: number }) {
  const db = await getDb();
  if (!db) return listRegistrations(filter);
  const c: any[] = [];
  if (filter?.programId) c.push(eq(registrations.programId, filter.programId));
  if (filter?.status) c.push(eq(registrations.status, filter.status));
  if (filter?.search) {
    const s = `%${filter.search}%`;
    c.push(or(ilike(registrations.firstName, s), ilike(registrations.lastName, s), ilike(registrations.email, s), ilike(registrations.school, s), ilike(registrations.normalizedWhatsapp, s)));
  }
  const rows = await db
    .select({ reg: registrations, programTitle: programs.title })
    .from(registrations)
    .leftJoin(programs, eq(registrations.programId, programs.id))
    .where(c.length ? and(...c) : undefined)
    .orderBy(desc(registrations.createdAt))
    .limit(50000);
  return rows.map(r => ({ ...r.reg, programTitle: r.programTitle }));
}

// --- Scheduled emails (PRD Phase 6) ---
export async function listScheduledRules() {
  const db = await getDb();
  if (!db) {
    return [...mock.scheduledEmailRules].sort((a, b) => a.kind.localeCompare(b.kind) || a.offsetMinutes - b.offsetMinutes || a.id - b.id);
  }
  return db.select().from(scheduledEmailRules).orderBy(scheduledEmailRules.kind, scheduledEmailRules.offsetMinutes, scheduledEmailRules.id);
}

export async function saveScheduledRule(values: InsertScheduledEmailRule & { id?: number }) {
  const db = await getDb();
  const { id, ...rawRest } = values;
  const rest = {
    ...rawRest,
    htmlBody: rawRest.htmlBody ? sanitizeEmailHtml(rawRest.htmlBody) : rawRest.htmlBody ?? null,
  };
  if (!db) {
    if (id) {
      const row = mock.scheduledEmailRules.find(r => r.id === id);
      if (!row) return undefined as unknown as ScheduledEmailRule;
      Object.assign(row, rest, { updatedAt: new Date() });
      return row;
    }
    const now = new Date();
    const row: ScheduledEmailRule = {
      id: mock.genId(),
      kind: rest.kind,
      label: rest.label,
      offsetMinutes: rest.offsetMinutes,
      enabled: rest.enabled ?? true,
      subject: rest.subject,
      body: rest.body,
      htmlBody: rest.htmlBody ?? null,
      createdAt: now,
      updatedAt: now,
    };
    mock.scheduledEmailRules.push(row);
    return row;
  }
  if (id) {
    const rows = await db.update(scheduledEmailRules).set({ ...rest, updatedAt: new Date() }).where(eq(scheduledEmailRules.id, id)).returning();
    return rows[0];
  }
  const rows = await db.insert(scheduledEmailRules).values(rest).returning();
  return rows[0];
}

export async function deleteScheduledRule(id: number) {
  const db = await getDb();
  if (!db) {
    mock.scheduledEmailRules = mock.scheduledEmailRules.filter(r => r.id !== id);
    mock.scheduledEmailDeliveries = mock.scheduledEmailDeliveries.filter(d => d.ruleId !== id);
    return;
  }
  await db.delete(scheduledEmailRules).where(eq(scheduledEmailRules.id, id));
}

export async function scheduledRuleStats() {
  const db = await getDb();
  if (!db) {
    const map = new Map<string, { ruleId: number; status: "PENDING" | "SENT" | "FAILED"; n: number }>();
    for (const d of mock.scheduledEmailDeliveries) {
      const k = `${d.ruleId}:${d.status}`;
      const cur = map.get(k);
      if (cur) cur.n += 1;
      else map.set(k, { ruleId: d.ruleId, status: d.status, n: 1 });
    }
    return Array.from(map.values());
  }
  return db
    .select({ ruleId: scheduledEmailDeliveries.ruleId, status: scheduledEmailDeliveries.status, n: sql<number>`count(*)::int` })
    .from(scheduledEmailDeliveries)
    .groupBy(scheduledEmailDeliveries.ruleId, scheduledEmailDeliveries.status);
}

export async function listAcceptedRegistrationsForProgram(programId: number) {
  const db = await getDb();
  if (!db) return mock.registrations.filter(r => r.programId === programId && r.status === "ACCEPTED");
  return db.select().from(registrations).where(and(eq(registrations.programId, programId), eq(registrations.status, "ACCEPTED")));
}

/** Atomically claim one (rule, registration) send. Returns the delivery id, or null if it was already sent / is being sent / failed too often. */
export async function claimDelivery(ruleId: number, registrationId: number) {
  const db = await getDb();
  if (!db) {
    const existing = mock.scheduledEmailDeliveries.find(d => d.ruleId === ruleId && d.registrationId === registrationId);
    const now = new Date();
    if (!existing) {
      const row: ScheduledDeliveryRow = {
        id: mock.genId(),
        ruleId,
        registrationId,
        status: "PENDING",
        attempts: 1,
        error: null,
        createdAt: now,
        updatedAt: now,
        sentAt: null,
      };
      mock.scheduledEmailDeliveries.push(row);
      return row.id;
    }
    const stale = new Date(Date.now() - 10 * 60_000);
    if ((existing.status === "FAILED" && existing.attempts < 3) || (existing.status === "PENDING" && existing.updatedAt < stale)) {
      existing.status = "PENDING";
      existing.attempts += 1;
      existing.updatedAt = now;
      return existing.id;
    }
    return null;
  }
  const inserted = await db.insert(scheduledEmailDeliveries).values({ ruleId, registrationId }).onConflictDoNothing().returning({ id: scheduledEmailDeliveries.id });
  if (inserted[0]) return inserted[0].id;
  const stale = new Date(Date.now() - 10 * 60_000);
  const retried = await db
    .update(scheduledEmailDeliveries)
    .set({ status: "PENDING", attempts: sql`${scheduledEmailDeliveries.attempts}+1`, updatedAt: new Date() })
    .where(
      and(
        eq(scheduledEmailDeliveries.ruleId, ruleId),
        eq(scheduledEmailDeliveries.registrationId, registrationId),
        or(
          and(eq(scheduledEmailDeliveries.status, "FAILED"), sql`${scheduledEmailDeliveries.attempts}<3`),
          and(eq(scheduledEmailDeliveries.status, "PENDING"), sql`${scheduledEmailDeliveries.updatedAt}<${stale}`),
        ),
      ),
    )
    .returning({ id: scheduledEmailDeliveries.id });
  return retried[0]?.id ?? null;
}

export async function finishDelivery(id: number, result: { ok: boolean; error?: string }) {
  const db = await getDb();
  if (!db) {
    const row = mock.scheduledEmailDeliveries.find(d => d.id === id);
    if (row) {
      if (result.ok) {
        row.status = "SENT";
        row.sentAt = new Date();
        row.error = null;
      } else {
        row.status = "FAILED";
        row.error = result.error ?? "Unknown error";
      }
      row.updatedAt = new Date();
    }
    return;
  }
  await db
    .update(scheduledEmailDeliveries)
    .set(result.ok ? { status: "SENT", sentAt: new Date(), error: null, updatedAt: new Date() } : { status: "FAILED", error: result.error ?? "Unknown error", updatedAt: new Date() })
    .where(eq(scheduledEmailDeliveries.id, id));
}

export function resetMockStoreForTests() {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("resetMockStoreForTests can only be called in test mode.");
  }
  const fresh = createMockStore();
  Object.assign(mock, fresh);
}
