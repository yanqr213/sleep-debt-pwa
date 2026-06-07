(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SleepDebt = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  const DAY_MINUTES = 24 * 60;
  const STORAGE_VERSION = 1;
  const DEFAULT_SETTINGS = {
    targetSleepMinutes: 8 * 60,
    recoveryDailyLimitMinutes: 60,
    weekStartsOn: 1
  };

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function isValidTime(value) {
    return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function timeToMinutes(value) {
    if (!isValidTime(value)) {
      throw new Error("Time must be in HH:MM format.");
    }
    const parts = value.split(":").map(Number);
    return parts[0] * 60 + parts[1];
  }

  function minutesToTime(minutes) {
    const normalized = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
    return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
  }

  function normalizeDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new Error("Date must be in YYYY-MM-DD format.");
    }
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new Error("Date is not valid.");
    }
    return value;
  }

  function formatDuration(minutes) {
    const rounded = Math.round(Math.abs(minutes));
    const hours = Math.floor(rounded / 60);
    const mins = rounded % 60;
    if (hours === 0) return `${mins}m`;
    if (mins === 0) return `${hours}h`;
    return `${hours}h ${mins}m`;
  }

  function signedDuration(minutes) {
    if (Math.round(minutes) === 0) return "0m";
    return `${minutes > 0 ? "+" : "-"}${formatDuration(minutes)}`;
  }

  function durationBetween(sleepTime, wakeTime) {
    const start = timeToMinutes(sleepTime);
    const end = timeToMinutes(wakeTime);
    let duration = end - start;
    if (duration <= 0) duration += DAY_MINUTES;
    return duration;
  }

  function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
  }

  function normalizeEntry(entry, settings) {
    const target = settings && Number.isFinite(Number(settings.targetSleepMinutes))
      ? Number(settings.targetSleepMinutes)
      : DEFAULT_SETTINGS.targetSleepMinutes;
    const normalized = {
      id: entry.id || `${entry.date || "entry"}-${Math.random().toString(36).slice(2, 8)}`,
      date: normalizeDate(entry.date),
      sleepTime: entry.sleepTime,
      wakeTime: entry.wakeTime,
      targetSleepMinutes: Math.round(clampNumber(entry.targetSleepMinutes, 240, 720, target)),
      caffeine: Boolean(entry.caffeine),
      lateExercise: Boolean(entry.lateExercise),
      lateScreen: Boolean(entry.lateScreen),
      notes: typeof entry.notes === "string" ? entry.notes.slice(0, 240) : ""
    };
    normalized.sleepMinutes = durationBetween(normalized.sleepTime, normalized.wakeTime);
    normalized.debtMinutes = normalized.targetSleepMinutes - normalized.sleepMinutes;
    return normalized;
  }

  function sortEntries(entries) {
    return entries.slice().sort((a, b) => a.date.localeCompare(b.date));
  }

  function calculateEntries(entries, settingsInput) {
    const settings = Object.assign({}, DEFAULT_SETTINGS, settingsInput || {});
    let rollingDebt = 0;
    return sortEntries(entries).map((entry) => {
      const normalized = normalizeEntry(entry, settings);
      rollingDebt = Math.max(0, rollingDebt + normalized.debtMinutes);
      return Object.assign({}, normalized, {
        rollingDebtMinutes: rollingDebt,
        sleepDeltaMinutes: normalized.sleepMinutes - normalized.targetSleepMinutes
      });
    });
  }

  function movingAverage(entries, days) {
    const calculated = calculateEntries(entries);
    return calculated.map((entry, index) => {
      const window = calculated.slice(Math.max(0, index - days + 1), index + 1);
      const total = window.reduce((sum, item) => sum + item.sleepMinutes, 0);
      return Object.assign({}, entry, {
        movingAverageMinutes: Math.round(total / window.length)
      });
    });
  }

  function getRecentEntries(entries, days) {
    const calculated = calculateEntries(entries);
    return calculated.slice(Math.max(0, calculated.length - days));
  }

  function summarize(entries, settingsInput) {
    const settings = Object.assign({}, DEFAULT_SETTINGS, settingsInput || {});
    const calculated = calculateEntries(entries, settings);
    const recent7 = calculated.slice(Math.max(0, calculated.length - 7));
    const totalSleep = recent7.reduce((sum, entry) => sum + entry.sleepMinutes, 0);
    const averageSleepMinutes = recent7.length ? Math.round(totalSleep / recent7.length) : 0;
    const latest = calculated[calculated.length - 1] || null;
    const totalDebtMinutes = latest ? latest.rollingDebtMinutes : 0;
    const riskFlags = recent7.reduce((acc, entry) => {
      if (entry.caffeine) acc.caffeine += 1;
      if (entry.lateExercise) acc.lateExercise += 1;
      if (entry.lateScreen) acc.lateScreen += 1;
      return acc;
    }, { caffeine: 0, lateExercise: 0, lateScreen: 0 });
    return {
      entries: calculated,
      daysLogged: calculated.length,
      averageSleepMinutes,
      totalDebtMinutes,
      recentDebtMinutes: recent7.reduce((sum, entry) => sum + Math.max(0, entry.debtMinutes), 0),
      bestSleepMinutes: calculated.reduce((best, entry) => Math.max(best, entry.sleepMinutes), 0),
      recoveryDays: estimateRecoveryDays(totalDebtMinutes, settings.recoveryDailyLimitMinutes),
      riskFlags
    };
  }

  function estimateRecoveryDays(debtMinutes, dailyLimitMinutes) {
    const limit = Math.max(15, Number(dailyLimitMinutes) || DEFAULT_SETTINGS.recoveryDailyLimitMinutes);
    if (debtMinutes <= 0) return 0;
    return Math.ceil(debtMinutes / limit);
  }

  function buildRecoveryPlan(entries, settingsInput) {
    const settings = Object.assign({}, DEFAULT_SETTINGS, settingsInput || {});
    const summary = summarize(entries, settings);
    const plan = [];
    const cap = Math.max(15, Number(settings.recoveryDailyLimitMinutes) || DEFAULT_SETTINGS.recoveryDailyLimitMinutes);
    if (summary.totalDebtMinutes <= 0) {
      plan.push("You are at or above target. Keep the schedule steady for the next few days.");
    } else {
      plan.push(`Recover about ${formatDuration(Math.min(cap, summary.totalDebtMinutes))} per day for ${summary.recoveryDays} day(s).`);
      plan.push("Prefer an earlier bedtime over a much later wake time to protect morning routine stability.");
    }
    if (summary.riskFlags.caffeine >= 3) {
      plan.push("Caffeine appears often this week. Try moving the last serving earlier or logging a cutoff time.");
    }
    if (summary.riskFlags.lateScreen >= 3) {
      plan.push("Late screen exposure is frequent. Add a short wind-down window before bed.");
    }
    if (summary.riskFlags.lateExercise >= 3) {
      plan.push("Late intense exercise is frequent. Move hard sessions earlier when possible.");
    }
    if (summary.averageSleepMinutes && summary.averageSleepMinutes < settings.targetSleepMinutes - 60) {
      plan.push("Average sleep is more than one hour below target. Make the next recovery step small and repeatable.");
    }
    return plan;
  }

  function getWeekStart(dateString, weekStartsOn) {
    const date = new Date(`${normalizeDate(dateString)}T00:00:00Z`);
    const day = date.getUTCDay();
    const offset = (day - weekStartsOn + 7) % 7;
    date.setUTCDate(date.getUTCDate() - offset);
    return date.toISOString().slice(0, 10);
  }

  function weeklyReport(entries, settingsInput) {
    const settings = Object.assign({}, DEFAULT_SETTINGS, settingsInput || {});
    const calculated = calculateEntries(entries, settings);
    const weeks = new Map();
    calculated.forEach((entry) => {
      const key = getWeekStart(entry.date, settings.weekStartsOn);
      if (!weeks.has(key)) weeks.set(key, []);
      weeks.get(key).push(entry);
    });
    return Array.from(weeks.entries()).map(([weekStart, weekEntries]) => {
      const totalSleep = weekEntries.reduce((sum, entry) => sum + entry.sleepMinutes, 0);
      const newDebt = weekEntries.reduce((sum, entry) => sum + Math.max(0, entry.debtMinutes), 0);
      const surplus = weekEntries.reduce((sum, entry) => sum + Math.max(0, -entry.debtMinutes), 0);
      return {
        weekStart,
        days: weekEntries.length,
        averageSleepMinutes: Math.round(totalSleep / weekEntries.length),
        newDebtMinutes: newDebt,
        surplusMinutes: surplus,
        endingDebtMinutes: weekEntries[weekEntries.length - 1].rollingDebtMinutes
      };
    });
  }

  function escapeCsv(value) {
    const text = String(value == null ? "" : value);
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }

  function exportCsv(entries, settingsInput) {
    const rows = calculateEntries(entries, settingsInput);
    const headers = [
      "date",
      "sleep_time",
      "wake_time",
      "sleep_minutes",
      "target_minutes",
      "daily_debt_minutes",
      "rolling_debt_minutes",
      "caffeine",
      "late_exercise",
      "late_screen",
      "notes"
    ];
    const lines = [headers.join(",")];
    rows.forEach((entry) => {
      lines.push([
        entry.date,
        entry.sleepTime,
        entry.wakeTime,
        entry.sleepMinutes,
        entry.targetSleepMinutes,
        entry.debtMinutes,
        entry.rollingDebtMinutes,
        entry.caffeine ? "yes" : "no",
        entry.lateExercise ? "yes" : "no",
        entry.lateScreen ? "yes" : "no",
        entry.notes
      ].map(escapeCsv).join(","));
    });
    return `${lines.join("\n")}\n`;
  }

  function exportJson(entries, settingsInput) {
    const payload = {
      version: STORAGE_VERSION,
      exportedAt: new Date().toISOString(),
      settings: Object.assign({}, DEFAULT_SETTINGS, settingsInput || {}),
      entries: sortEntries(entries).map((entry) => normalizeEntry(entry, settingsInput || DEFAULT_SETTINGS))
    };
    return JSON.stringify(payload, null, 2);
  }

  function importJson(text) {
    let parsed;
    try {
      parsed = typeof text === "string" ? JSON.parse(text) : text;
    } catch (error) {
      throw new Error("Could not parse JSON import.");
    }
    if (!parsed || !Array.isArray(parsed.entries)) {
      throw new Error("Import must contain an entries array.");
    }
    const settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
    const entries = parsed.entries.map((entry) => normalizeEntry(entry, settings));
    return {
      version: parsed.version || STORAGE_VERSION,
      settings,
      entries: mergeEntries([], entries)
    };
  }

  function mergeEntries(existing, incoming) {
    const byDate = new Map();
    sortEntries(existing).forEach((entry) => byDate.set(entry.date, entry));
    sortEntries(incoming).forEach((entry) => byDate.set(entry.date, entry));
    return sortEntries(Array.from(byDate.values()));
  }

  function validateEntry(entry) {
    const errors = [];
    try {
      normalizeDate(entry.date);
    } catch (error) {
      errors.push("Choose a valid date.");
    }
    if (!isValidTime(entry.sleepTime)) errors.push("Enter bedtime as HH:MM.");
    if (!isValidTime(entry.wakeTime)) errors.push("Enter wake time as HH:MM.");
    const target = Number(entry.targetSleepMinutes);
    if (!Number.isFinite(target) || target < 240 || target > 720) {
      errors.push("Target sleep must be between 4 and 12 hours.");
    }
    return errors;
  }

  function createDefaultState(today) {
    return {
      version: STORAGE_VERSION,
      settings: Object.assign({}, DEFAULT_SETTINGS),
      entries: []
    };
  }

  return {
    DAY_MINUTES,
    DEFAULT_SETTINGS,
    STORAGE_VERSION,
    buildRecoveryPlan,
    calculateEntries,
    createDefaultState,
    durationBetween,
    estimateRecoveryDays,
    exportCsv,
    exportJson,
    formatDuration,
    getRecentEntries,
    importJson,
    isValidTime,
    mergeEntries,
    minutesToTime,
    movingAverage,
    normalizeEntry,
    signedDuration,
    summarize,
    timeToMinutes,
    validateEntry,
    weeklyReport
  };
});
