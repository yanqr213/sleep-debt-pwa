const STORAGE_KEY = "sleep-debt-pwa-state-v1";
const CURRENT_DATE = new Date().toISOString().slice(0, 10);

const state = loadState();

const form = document.querySelector("#entry-form");
const statusEl = document.querySelector("#status");
const fileInput = document.querySelector("#import-file");
const installButton = document.querySelector("#install-button");
let deferredInstallPrompt = null;

function $(selector) {
  return document.querySelector(selector);
}

function loadState() {
  const fallback = SleepDebt.createDefaultState(CURRENT_DATE);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const imported = SleepDebt.importJson(raw);
    return {
      version: SleepDebt.STORAGE_VERSION,
      settings: Object.assign({}, SleepDebt.DEFAULT_SETTINGS, imported.settings),
      entries: imported.entries
    };
  } catch (error) {
    console.warn("Using default state after load failure.", error);
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, SleepDebt.exportJson(state.entries, state.settings));
}

function setStatus(message) {
  statusEl.textContent = message;
  window.clearTimeout(setStatus.timer);
  setStatus.timer = window.setTimeout(() => {
    statusEl.textContent = "Saved locally in this browser.";
  }, 3000);
}

function minutesFromHoursInput(value, fallbackMinutes) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallbackMinutes;
  return Math.round(number * 60);
}

function hoursFromMinutes(minutes) {
  return Math.round((minutes / 60) * 10) / 10;
}

function readFormEntry() {
  return {
    id: $("#entry-id").value || undefined,
    date: $("#date").value,
    sleepTime: $("#sleep-time").value,
    wakeTime: $("#wake-time").value,
    targetSleepMinutes: minutesFromHoursInput($("#target-sleep").value, state.settings.targetSleepMinutes),
    caffeine: $("#caffeine").checked,
    lateExercise: $("#late-exercise").checked,
    lateScreen: $("#late-screen").checked,
    notes: $("#notes").value.trim()
  };
}

function resetForm(date) {
  form.reset();
  $("#entry-id").value = "";
  $("#date").value = date || CURRENT_DATE;
  $("#sleep-time").value = "23:00";
  $("#wake-time").value = "07:00";
  $("#target-sleep").value = hoursFromMinutes(state.settings.targetSleepMinutes);
  $("#target-range").value = hoursFromMinutes(state.settings.targetSleepMinutes);
}

function upsertEntry(entry) {
  const normalized = SleepDebt.normalizeEntry(entry, state.settings);
  state.entries = SleepDebt.mergeEntries(state.entries.filter((item) => item.id !== normalized.id), [normalized]);
  state.settings.targetSleepMinutes = normalized.targetSleepMinutes;
  saveState();
  render();
}

function deleteEntry(date) {
  state.entries = state.entries.filter((entry) => entry.date !== date);
  saveState();
  render();
  setStatus("Entry deleted.");
}

function editEntry(date) {
  const entry = state.entries.find((item) => item.date === date);
  if (!entry) return;
  $("#entry-id").value = entry.id;
  $("#date").value = entry.date;
  $("#sleep-time").value = entry.sleepTime;
  $("#wake-time").value = entry.wakeTime;
  $("#target-sleep").value = hoursFromMinutes(entry.targetSleepMinutes);
  $("#target-range").value = hoursFromMinutes(entry.targetSleepMinutes);
  $("#caffeine").checked = entry.caffeine;
  $("#late-exercise").checked = entry.lateExercise;
  $("#late-screen").checked = entry.lateScreen;
  $("#notes").value = entry.notes;
  $("#sleep-time").focus();
}

function render() {
  const summary = SleepDebt.summarize(state.entries, state.settings);
  renderSummary(summary);
  renderPlan(summary);
  renderTrend(summary.entries);
  renderTable(summary.entries);
  renderWeeklyReport(SleepDebt.weeklyReport(state.entries, state.settings));
  renderPrint(summary);
  statusEl.textContent = "Saved locally in this browser.";
}

function renderSummary(summary) {
  $("#days-logged").textContent = summary.daysLogged;
  $("#avg-sleep").textContent = summary.averageSleepMinutes ? SleepDebt.formatDuration(summary.averageSleepMinutes) : "0m";
  $("#sleep-debt").textContent = SleepDebt.formatDuration(summary.totalDebtMinutes);
  $("#recovery-days").textContent = summary.recoveryDays;
}

function renderPlan(summary) {
  const plan = SleepDebt.buildRecoveryPlan(state.entries, state.settings);
  $("#plan-list").innerHTML = plan.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  const latest = summary.entries[summary.entries.length - 1];
  $("#today-detail").textContent = latest
    ? `${latest.date}: ${SleepDebt.formatDuration(latest.sleepMinutes)} slept, ${formatTargetDelta(latest.debtMinutes)}.`
    : "Add a sleep entry to generate a plan.";
}

function formatTargetDelta(debtMinutes) {
  if (Math.round(debtMinutes) === 0) return "on target";
  const label = debtMinutes > 0 ? "short by" : "surplus by";
  return `${label} ${SleepDebt.formatDuration(debtMinutes)}`;
}

function renderTrend(entries) {
  const chart = $("#trend-chart");
  chart.innerHTML = "";
  const recent = entries.slice(Math.max(0, entries.length - 14));
  if (!recent.length) {
    chart.innerHTML = "<p>No entries yet.</p>";
    return;
  }
  const max = Math.max(...recent.map((entry) => entry.sleepMinutes), state.settings.targetSleepMinutes, 60);
  recent.forEach((entry) => {
    const bar = document.createElement("div");
    bar.className = "bar";
    bar.style.height = `${Math.max(10, Math.round((entry.sleepMinutes / max) * 100))}%`;
    bar.title = `${entry.date}: ${SleepDebt.formatDuration(entry.sleepMinutes)}`;
    bar.innerHTML = `<span>${escapeHtml(entry.date.slice(5))}</span>`;
    if (entry.sleepMinutes >= entry.targetSleepMinutes) bar.classList.add("met");
    chart.appendChild(bar);
  });
}

function renderTable(entries) {
  const tbody = $("#entries-body");
  if (!entries.length) {
    tbody.innerHTML = "<tr><td colspan=\"8\">No entries yet.</td></tr>";
    return;
  }
  tbody.innerHTML = entries.slice().reverse().map((entry) => `
    <tr>
      <td>${escapeHtml(entry.date)}</td>
      <td>${escapeHtml(entry.sleepTime)}-${escapeHtml(entry.wakeTime)}</td>
      <td>${SleepDebt.formatDuration(entry.sleepMinutes)}</td>
      <td>${SleepDebt.formatDuration(entry.targetSleepMinutes)}</td>
      <td class="${entry.debtMinutes > 0 ? "debt" : "surplus"}">${SleepDebt.signedDuration(entry.debtMinutes)}</td>
      <td>${SleepDebt.formatDuration(entry.rollingDebtMinutes)}</td>
      <td>${habitBadges(entry)}</td>
      <td class="row-actions">
        <button type="button" data-action="edit" data-date="${escapeHtml(entry.date)}" aria-label="Edit ${escapeHtml(entry.date)}">Edit</button>
        <button type="button" data-action="delete" data-date="${escapeHtml(entry.date)}" aria-label="Delete ${escapeHtml(entry.date)}">Delete</button>
      </td>
    </tr>
  `).join("");
}

function habitBadges(entry) {
  const items = [];
  if (entry.caffeine) items.push("Caffeine");
  if (entry.lateExercise) items.push("Exercise");
  if (entry.lateScreen) items.push("Screen");
  return items.length ? items.map((item) => `<span class="badge">${item}</span>`).join(" ") : "<span class=\"muted\">Clear</span>";
}

function renderWeeklyReport(weeks) {
  const list = $("#week-list");
  if (!weeks.length) {
    list.innerHTML = "<li>No weekly report yet.</li>";
    return;
  }
  list.innerHTML = weeks.slice().reverse().slice(0, 6).map((week) => `
    <li>
      <strong>${escapeHtml(week.weekStart)}</strong>
      <span>${week.days} day(s), avg ${SleepDebt.formatDuration(week.averageSleepMinutes)}, new debt ${SleepDebt.formatDuration(week.newDebtMinutes)}, ending debt ${SleepDebt.formatDuration(week.endingDebtMinutes)}</span>
    </li>
  `).join("");
}

function renderPrint(summary) {
  $("#print-date").textContent = new Date().toLocaleDateString();
  $("#print-summary").textContent = `${summary.daysLogged} day(s) logged. Average sleep ${SleepDebt.formatDuration(summary.averageSleepMinutes)}. Current sleep debt ${SleepDebt.formatDuration(summary.totalDebtMinutes)}.`;
  $("#print-plan").innerHTML = SleepDebt.buildRecoveryPlan(state.entries, state.settings).map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#039;"
  }[char]));
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const entry = readFormEntry();
  const errors = SleepDebt.validateEntry(entry);
  if (errors.length) {
    setStatus(errors.join(" "));
    return;
  }
  upsertEntry(entry);
  resetForm(entry.date);
  setStatus("Entry saved.");
});

$("#target-range").addEventListener("input", (event) => {
  $("#target-sleep").value = event.target.value;
});

$("#target-sleep").addEventListener("input", (event) => {
  $("#target-range").value = event.target.value;
});

$("#entries-body").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const date = button.dataset.date;
  if (button.dataset.action === "edit") editEntry(date);
  if (button.dataset.action === "delete") deleteEntry(date);
});

$("#export-json").addEventListener("click", () => {
  download("sleep-debt-data.json", SleepDebt.exportJson(state.entries, state.settings), "application/json");
});

$("#export-csv").addEventListener("click", () => {
  download("sleep-debt-data.csv", SleepDebt.exportCsv(state.entries, state.settings), "text/csv");
});

$("#print-button").addEventListener("click", () => window.print());

$("#clear-button").addEventListener("click", () => {
  const confirmed = window.confirm("Clear all local sleep entries?");
  if (!confirmed) return;
  state.entries = [];
  saveState();
  render();
  setStatus("All local entries cleared.");
});

fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  if (!file) return;
  try {
    const imported = SleepDebt.importJson(await file.text());
    state.settings = Object.assign({}, state.settings, imported.settings);
    state.entries = SleepDebt.mergeEntries(state.entries, imported.entries);
    saveState();
    render();
    setStatus("JSON import merged by date.");
  } catch (error) {
    setStatus(error.message);
  } finally {
    fileInput.value = "";
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installButton.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Service worker registration failed.", error);
    });
  });
}

resetForm(CURRENT_DATE);
render();
