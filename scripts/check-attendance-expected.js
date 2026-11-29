// Regression check for the attendance "expected" roster (S16, review #2).
//
// Compares GET /api/analytics/attendance (expected + turnout per activity) against an
// independent SQL computation of the same rule:
//   expected at an activity = teens of that base (any base for a cross-base activity, and
//   only members of the activity's platoons/squads when it has groups) who are not deleted,
//   not INACTIVE, had joined (dateJoined ?? createdAt) on/before the activity date, and had
//   not graduated/left by then (graduatedAt / leftAt > date; LEFT/GRADUATED with no date =
//   already gone).
//
// Usage (against a running dev server + its database - never production):
//   DATABASE_URL=... CHECK_URL=http://localhost:3101 CHECK_EMAIL=... CHECK_PASSWORD=... \
//     CHECK_FROM=2026-06-01 CHECK_TO=2026-11-29 [CHECK_BASE_ID=...] node scripts/check-attendance-expected.js
// Exits 1 on any mismatch.
const { PrismaClient } = require("@prisma/client");

const BASE = process.env.CHECK_URL || "http://localhost:3000";
const FROM = process.env.CHECK_FROM || "2026-01-01";
const TO = process.env.CHECK_TO || new Date().toISOString().slice(0, 10);

function cookieJar() {
  const jar = new Map();
  return {
    store(res) {
      const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
      for (const c of raw) {
        const [pair] = c.split(";");
        const i = pair.indexOf("=");
        jar.set(pair.slice(0, i), pair.slice(i + 1));
      }
    },
    header: () => Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join("; "),
  };
}

async function login(jar) {
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  jar.store(csrfRes);
  const { csrfToken } = await csrfRes.json();
  const body = new URLSearchParams({ csrfToken, email: process.env.CHECK_EMAIL, password: process.env.CHECK_PASSWORD, json: "true" });
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: jar.header() },
    body,
    redirect: "manual",
  });
  jar.store(res);
}

const ROSTER_SQL = `
  t."deletedAt" IS NULL AND t.status <> 'INACTIVE'
  AND COALESCE(t."dateJoined", t."createdAt") <= a.date
  AND (t."graduatedAt" > a.date OR (t."graduatedAt" IS NULL AND t.status <> 'GRADUATED'))
  AND (t."leftAt" > a.date OR (t."leftAt" IS NULL AND t.status <> 'LEFT'))
  AND (a."baseId" IS NULL OR t."baseId" = a."baseId")
  AND (
    NOT EXISTS (SELECT 1 FROM "_ActivityToGroup" ag WHERE ag."A" = a.id)
    OR t."groupId" IN (SELECT ag."B" FROM "_ActivityToGroup" ag WHERE ag."A" = a.id)
    OR EXISTS (SELECT 1 FROM "GroupMember" gm JOIN "_ActivityToGroup" ag ON ag."B" = gm."groupId" AND ag."A" = a.id WHERE gm."teenId" = t.id)
  )`;

async function main() {
  const prisma = new PrismaClient();
  const jar = cookieJar();
  await login(jar);
  const params = new URLSearchParams({ from: FROM, to: TO });
  if (process.env.CHECK_BASE_ID) params.set("baseId", process.env.CHECK_BASE_ID);
  const res = await fetch(`${BASE}/api/analytics/attendance?${params}`, { headers: { Cookie: jar.header() } });
  if (!res.ok) throw new Error(`attendance API ${res.status}: ${await res.text()}`);
  const { points } = await res.json();

  let failures = 0;
  for (const p of points) {
    const [row] = await prisma.$queryRawUnsafe(
      `SELECT
         (SELECT count(*)::int FROM "Teen" t WHERE ${ROSTER_SQL}) AS expected,
         (SELECT count(*)::int FROM "Teen" t JOIN "ActivityParticipation" ap ON ap."teenId" = t.id AND ap."activityId" = a.id AND ap.attended WHERE ${ROSTER_SQL}) AS present_expected,
         (SELECT count(*)::int FROM "ActivityParticipation" ap WHERE ap."activityId" = a.id) AS rows
       FROM "Activity" a WHERE a.id = $1`,
      p.activityId,
    );
    const rate = row.rows === 0 ? null : row.expected > 0 ? Math.round((row.present_expected / row.expected) * 1000) / 10 : null;
    const ok = row.expected === p.expected && rate === p.rate && (row.rows > 0) === p.recorded;
    if (!ok) failures++;
    console.log(
      `${ok ? "OK  " : "FAIL"} ${p.date.slice(0, 10)} ${p.baseName ?? "cross-base"} ${p.name}: api expected=${p.expected} rate=${p.rate} | sql expected=${row.expected} rate=${rate}`,
    );
  }
  await prisma.$disconnect();
  console.log(`${points.length} activities checked, ${failures} mismatch(es)`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
