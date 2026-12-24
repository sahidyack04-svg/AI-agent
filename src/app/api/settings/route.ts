import { prisma } from "@/lib/db";
import { getWhatsAppConfig } from "@/lib/whatsapp";
import { requireUserId, unauthorizedResponse, UnauthorizedError } from "@/lib/session";

async function getOrCreateSettings(userId: string) {
  return prisma.settings.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export async function GET() {
  try {
    const userId = await requireUserId();
    const settings = await getOrCreateSettings(userId);
    return Response.json(settings);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    throw err;
  }
}

// Converts a wall-clock "HH:mm" reading in `timeZone` into the UTC instant it
// refers to, by iterating Intl's round-trip (a timezone's UTC offset can only
// be found by formatting a guess and correcting for the difference — there is
// no direct "local time in zone X -> UTC" conversion in the Intl API).
export function zonedWallTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  // `target` is the wall-clock reading we're solving for, fixed for the whole
  // loop. Each pass measures how far the current guess's local reading in
  // `timeZone` drifts from that FIXED target and corrects by exactly that much.
  // Comparing against the evolving guess instead (as an earlier version of
  // this function did) reapplies the zone's UTC offset on every iteration —
  // for a loop of 2 fixed iterations that overshoots by one full offset
  // width every time (e.g. 19:00 Asia/Kolkata resolved to 13:30 IST instead
  // of 19:00 IST), silently mis-timing every scheduled reminder.
  const target = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let utcGuess = new Date(target);
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(utcGuess);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const seenAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
    utcGuess = new Date(utcGuess.getTime() - (seenAsUtc - target));
  }
  return utcGuess;
}

// Next UTC instant at which `hhmm` occurs in `timeZone`. Without a timeZone,
// falls back to the server's own local clock (UTC in production on Vercel) —
// which silently mismatches any non-UTC user and is why this must be passed
// Settings.timezone whenever it's known.
export function nextTimeToday(hhmm: string, timeZone?: string | null): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const now = new Date();

  if (!timeZone) {
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    return d;
  }

  const todayParts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(todayParts.find((p) => p.type === type)?.value);
  const y = get("year");
  const mo = get("month");
  const d = get("day");

  const todayAt = zonedWallTimeToUtc(y, mo, d, h, m, timeZone);
  if (todayAt.getTime() > now.getTime()) return todayAt;
  return zonedWallTimeToUtc(y, mo, d + 1, h, m, timeZone);
}

async function syncDiscoveryDigestReminder(userId: string, enabled: boolean, time: string, timeZone: string | null) {
  const existing = await prisma.reminder.findFirst({ where: { userId, isDiscoveryDigest: true } });

  if (!enabled) {
    if (existing) await prisma.reminder.update({ where: { id: existing.id }, data: { status: "cancelled" } });
    return;
  }

  if (existing) {
    await prisma.reminder.update({
      where: { id: existing.id },
      data: { dueAt: nextTimeToday(time, timeZone), status: "scheduled" },
    });
  } else {
    await prisma.reminder.create({
      data: {
        userId,
        text: "Your daily discovery summary",
        dueAt: nextTimeToday(time, timeZone),
        channel: "whatsapp",
        repeat: "daily",
        status: "scheduled",
        isDiscoveryDigest: true,
      },
    });
  }
}

/**
 * Schedules a recurring WhatsApp nudge at the configured evening check-in
 * time — but only when a REAL (non-placeholder) message template is
 * configured. Meta's default "hello_world" sample template ignores any
 * custom body text, so sending through it would report "sent" in the DB
 * while actually delivering meaningless placeholder content — worse than not
 * sending at all. Until a real template is approved, the evening check-in
 * still works perfectly via the existing client-side "show it next time you
 * open the app" check; this just adds an optional proactive nudge on top.
 */
async function syncEveningCheckInReminder(userId: string, enabled: boolean, time: string, timeZone: string | null) {
  const config = getWhatsAppConfig();
  const hasRealTemplate = Boolean(config) && (process.env.WHATSAPP_TEMPLATE_NAME ?? "hello_world") !== "hello_world";
  const existing = await prisma.reminder.findFirst({ where: { userId, isEveningCheckIn: true } });

  if (!enabled || !hasRealTemplate) {
    if (existing) await prisma.reminder.update({ where: { id: existing.id }, data: { status: "cancelled" } });
    return;
  }

  if (existing) {
    await prisma.reminder.update({
      where: { id: existing.id },
      data: { dueAt: nextTimeToday(time, timeZone), status: "scheduled" },
    });
  } else {
    await prisma.reminder.create({
      data: {
        userId,
        text: "Time for your AIRA evening check-in — open the app to review today's tasks.",
        dueAt: nextTimeToday(time, timeZone),
        channel: "whatsapp",
        repeat: "daily",
        status: "scheduled",
        isEveningCheckIn: true,
      },
    });
  }
}

const HHMM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const MM_DD_PATTERN = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export async function PUT(req: Request) {
  try {
    return await handlePut(req);
  } catch (err) {
    if (err instanceof UnauthorizedError) return unauthorizedResponse();
    // Never let an unhandled exception fall through to Next.js's generic,
    // non-JSON 500 — the client always expects a parseable error body here.
    console.error("[settings PUT] unexpected error:", err);
    return Response.json({ error: "Couldn't save settings right now. Please try again." }, { status: 500 });
  }
}

async function handlePut(req: Request): Promise<Response> {
  const userId = await requireUserId();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const allowed = [
    "userName",
    "helpWith",
    "userContext",
    "voiceEnabled",
    "autoGreeting",
    "preferredVoice",
    "speechRate",
    "speechVolume",
    "speechLang",
    "theme",
    "galaxyIntensity",
    "latitude",
    "longitude",
    "locationLabel",
    "whatsappDiscoverySummary",
    "discoverySummaryTime",
    "enabledReminderCategories",
    "celebrationsEnabled",
    "planningSkippedDate",
    "eveningCheckInEnabled",
    "eveningCheckInTime",
    "eveningCheckInDoneDate",
    "eveningCheckInSkippedDate",
    "grade",
    "curriculum",
    "examSystem",
    "academicYear",
    "targetExam",
    "academicOnboardingStep",
    "academicOnboarded",
    "schoolName",
    "schoolLocation",
    "schoolWebsite",
    "schoolCalendarNotes",
    "schoolWorkingDays",
    "schoolExamScheduleNotes",
    "mediumOfInstruction",
    "classSection",
    "preferredLanguage",
    "explanationStyle",
    "responseLength",
    "learningPreference",
    "currentPriorities",
    "timezone",
    "leaderboardOptIn",
    "realtimeVoiceEnabled",
    "briefingSections",
    "accentColor",
    "seasonalModeEnabled",
    "festivalDecorationsEnabled",
    "animationIntensity",
    "manualSeasonalTheme",
    "festivalRegion",
    "momentsEnabled",
    "celebrationSoundEnabled",
    "birthday",
  ] as const;

  const EXPLANATION_STYLES = ["simple", "detailed", "balanced"];
  const RESPONSE_LENGTHS = ["short", "medium", "long"];
  const ACCENT_COLORS = ["lavender", "periwinkle", "mauve", "champagne"];
  if ("accentColor" in body && body.accentColor !== null && !ACCENT_COLORS.includes(String(body.accentColor))) {
    return Response.json({ error: `accentColor must be one of ${ACCENT_COLORS.join(", ")} or null` }, { status: 400 });
  }
  const INTENSITIES = ["off", "low", "medium", "high"];
  if ("animationIntensity" in body && !INTENSITIES.includes(String(body.animationIntensity))) {
    return Response.json({ error: `animationIntensity must be one of ${INTENSITIES.join(", ")}` }, { status: 400 });
  }
  const SEASONAL_THEMES = [
    "auto",
    "default",
    "winter",
    "christmas",
    "new_year",
    "spring",
    "summer",
    "monsoon",
    "autumn",
    "diwali",
    "pongal",
    "valentines",
    "holi",
    "eid",
    "onam",
    "navaratri",
    "halloween",
    "easter",
  ];
  if ("manualSeasonalTheme" in body && body.manualSeasonalTheme !== null && !SEASONAL_THEMES.includes(String(body.manualSeasonalTheme))) {
    return Response.json({ error: `manualSeasonalTheme must be one of ${SEASONAL_THEMES.join(", ")} or null` }, { status: 400 });
  }
  const FESTIVAL_REGIONS = ["everywhere", "global"];
  if ("festivalRegion" in body && body.festivalRegion !== null && !FESTIVAL_REGIONS.includes(String(body.festivalRegion))) {
    return Response.json({ error: `festivalRegion must be one of ${FESTIVAL_REGIONS.join(", ")} or null` }, { status: 400 });
  }
  if ("birthday" in body && body.birthday !== null && !MM_DD_PATTERN.test(String(body.birthday))) {
    return Response.json({ error: "birthday must be in MM-DD format or null" }, { status: 400 });
  }
  if ("explanationStyle" in body && body.explanationStyle !== null && !EXPLANATION_STYLES.includes(String(body.explanationStyle))) {
    return Response.json({ error: `explanationStyle must be one of ${EXPLANATION_STYLES.join(", ")} or null` }, { status: 400 });
  }
  if ("responseLength" in body && body.responseLength !== null && !RESPONSE_LENGTHS.includes(String(body.responseLength))) {
    return Response.json({ error: `responseLength must be one of ${RESPONSE_LENGTHS.join(", ")} or null` }, { status: 400 });
  }
  if ("discoverySummaryTime" in body && !HHMM_PATTERN.test(String(body.discoverySummaryTime))) {
    return Response.json({ error: "discoverySummaryTime must be in HH:mm format." }, { status: 400 });
  }
  if ("eveningCheckInTime" in body && !HHMM_PATTERN.test(String(body.eveningCheckInTime))) {
    return Response.json({ error: "eveningCheckInTime must be in HH:mm format." }, { status: 400 });
  }
  if ("timezone" in body && body.timezone !== null) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: String(body.timezone) });
    } catch {
      return Response.json({ error: "timezone must be a valid IANA timezone name (e.g. Asia/Kolkata) or null." }, { status: 400 });
    }
  }

  const data: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) data[key] = body[key];
  }

  await getOrCreateSettings(userId);
  const updated = await prisma.settings.update({ where: { userId }, data });

  if ("whatsappDiscoverySummary" in data || "discoverySummaryTime" in data || "timezone" in data) {
    await syncDiscoveryDigestReminder(userId, updated.whatsappDiscoverySummary, updated.discoverySummaryTime, updated.timezone);
  }

  if ("eveningCheckInEnabled" in data || "eveningCheckInTime" in data || "timezone" in data) {
    await syncEveningCheckInReminder(userId, updated.eveningCheckInEnabled, updated.eveningCheckInTime, updated.timezone);
  }

  return Response.json(updated);
}
