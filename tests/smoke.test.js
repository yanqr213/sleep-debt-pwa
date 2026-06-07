const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const SleepDebt = require("../sleep.js");

const fixtures = [
  { id: "a", date: "2026-06-01", sleepTime: "23:00", wakeTime: "07:00", targetSleepMinutes: 480 },
  { id: "b", date: "2026-06-02", sleepTime: "00:30", wakeTime: "06:30", targetSleepMinutes: 480, caffeine: true },
  { id: "c", date: "2026-06-03", sleepTime: "22:30", wakeTime: "07:30", targetSleepMinutes: 480, lateScreen: true }
];

test("timeToMinutes parses HH:MM", () => {
  assert.equal(SleepDebt.timeToMinutes("07:30"), 450);
});

test("timeToMinutes rejects invalid time", () => {
  assert.throws(() => SleepDebt.timeToMinutes("24:00"), /HH:MM/);
});

test("minutesToTime wraps over midnight", () => {
  assert.equal(SleepDebt.minutesToTime(1500), "01:00");
});

test("durationBetween handles same-day sleep", () => {
  assert.equal(SleepDebt.durationBetween("00:30", "06:30"), 360);
});

test("durationBetween handles cross-midnight sleep", () => {
  assert.equal(SleepDebt.durationBetween("23:00", "07:00"), 480);
});

test("durationBetween treats equal times as 24 hours", () => {
  assert.equal(SleepDebt.durationBetween("08:00", "08:00"), 1440);
});

test("normalizeEntry computes daily debt", () => {
  const entry = SleepDebt.normalizeEntry(fixtures[1]);
  assert.equal(entry.debtMinutes, 120);
});

test("calculateEntries sorts by date", () => {
  const rows = SleepDebt.calculateEntries([fixtures[2], fixtures[0]]);
  assert.deepEqual(rows.map((row) => row.date), ["2026-06-01", "2026-06-03"]);
});

test("rolling debt never goes below zero", () => {
  const rows = SleepDebt.calculateEntries(fixtures);
  assert.deepEqual(rows.map((row) => row.rollingDebtMinutes), [0, 120, 60]);
});

test("summarize calculates average sleep", () => {
  const summary = SleepDebt.summarize(fixtures);
  assert.equal(summary.averageSleepMinutes, 460);
});

test("summarize counts habit flags", () => {
  const summary = SleepDebt.summarize(fixtures);
  assert.equal(summary.riskFlags.caffeine, 1);
  assert.equal(summary.riskFlags.lateScreen, 1);
});

test("estimateRecoveryDays rounds up", () => {
  assert.equal(SleepDebt.estimateRecoveryDays(121, 60), 3);
});

test("buildRecoveryPlan includes recovery when debt exists", () => {
  assert.match(SleepDebt.buildRecoveryPlan(fixtures).join(" "), /Recover/);
});

test("weeklyReport groups by week", () => {
  const weeks = SleepDebt.weeklyReport(fixtures);
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].days, 3);
});

test("exportCsv includes header and escaped notes", () => {
  const csv = SleepDebt.exportCsv([{ ...fixtures[0], notes: "slept, well" }]);
  assert.match(csv, /^date,sleep_time,wake_time/);
  assert.match(csv, /"slept, well"/);
});

test("exportJson and importJson round trip entries", () => {
  const json = SleepDebt.exportJson(fixtures);
  const imported = SleepDebt.importJson(json);
  assert.equal(imported.entries.length, 3);
  assert.equal(imported.entries[0].date, "2026-06-01");
});

test("importJson rejects malformed payload", () => {
  assert.throws(() => SleepDebt.importJson("{ nope"), /parse/);
  assert.throws(() => SleepDebt.importJson("{}"), /entries/);
});

test("mergeEntries replaces by date", () => {
  const merged = SleepDebt.mergeEntries([fixtures[0]], [{ ...fixtures[0], sleepTime: "22:00" }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].sleepTime, "22:00");
});

test("validateEntry returns form errors", () => {
  const errors = SleepDebt.validateEntry({ date: "bad", sleepTime: "25:00", wakeTime: "07:00", targetSleepMinutes: 100 });
  assert.equal(errors.length, 3);
});

test("movingAverage adds moving average minutes", () => {
  const rows = SleepDebt.movingAverage(fixtures, 2);
  assert.equal(rows[2].movingAverageMinutes, 450);
});

test("default state starts empty for real user logs", () => {
  const state = SleepDebt.createDefaultState("2026-06-07");
  assert.deepEqual(state.entries, []);
  assert.equal(state.settings.targetSleepMinutes, 480);
});

test("PWA manifest has standalone display and icons", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.length >= 2);
});

test("service worker declares install activate and fetch hooks", () => {
  const sw = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
  assert.match(sw, /addEventListener\("install"/);
  assert.match(sw, /addEventListener\("activate"/);
  assert.match(sw, /addEventListener\("fetch"/);
  assert.match(sw, /cache\.addAll\(APP_SHELL\)/);
  assert.match(sw, /sleep-debt-pwa-v2/);
  assert.match(sw, /isAppShellRequest/);
});

test("HTML registers manifest and app scripts", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.match(html, /rel="manifest"/);
  assert.match(html, /sleep\.js/);
  assert.match(html, /app\.js/);
});
