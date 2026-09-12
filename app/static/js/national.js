const state = {
  metadata: null,
  lastResult: null,
  perAge: false,
};

const $ = (id) => document.getElementById(id);

const fmtNumber = (value, digits = 0) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(Number(value));
};

const fmtCompact = (value, digits = 1) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("fr-FR", {
    notation: "compact",
    maximumFractionDigits: digits,
  }).format(Number(value));
};

function setStatus(text, ok = false) {
  const el = $("apiStatus");
  el.textContent = "";
  const dot = document.createElement("span");
  dot.className = "status-dot";
  el.appendChild(dot);
  el.appendChild(document.createTextNode(text));
  el.classList.toggle("ok", ok);

  const side = $("sidebarApiStatus").parentElement;
  $("sidebarApiStatus").textContent = text;
  side.classList.toggle("ok", ok);
}

function formatApiError(detail, status) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : "entrée";
        return `${field} : ${item.msg || "valeur invalide"}`;
      })
      .join(" · ");
  }
  return `Erreur HTTP ${status}`;
}

async function fetchJSON(url, options = {}) {
  const response = await fetch(url, options);
  let data;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) throw new Error(formatApiError(data?.detail, response.status));
  return data;
}

function contextsFor(contactSet) {
  return contactSet === "polymod"
    ? state.metadata.contexts_by_contact_set.polymod
    : state.metadata.contexts_by_contact_set.sfm;
}

function fillSelect(select, items, preferred) {
  select.innerHTML = "";
  items.forEach((item) => {
    const option = document.createElement("option");
    option.value = typeof item === "string" ? item : item.value;
    option.textContent = typeof item === "string" ? item : item.label;
    select.appendChild(option);
  });
  const values = items.map((x) => (typeof x === "string" ? x : x.value));
  select.value = values.includes(preferred) ? preferred : values[0];
}

function populateContactSets() {
  fillSelect($("contactSet"), state.metadata.contact_sets, state.metadata.defaults.contact_set);
  populateContextSelectors(true);
}

function populateContextSelectors(forceDefault = false) {
  const list = contextsFor($("contactSet").value);
  const previousSimulation = forceDefault ? state.metadata.defaults.context : $("simulationContext").value;
  const previousDisplay = forceDefault ? state.metadata.defaults.context : $("contextSelect").value;
  fillSelect($("simulationContext"), list, previousSimulation || "all");
  fillSelect($("contextSelect"), list, previousDisplay || $("simulationContext").value || "all");
}

function populateSolvers() {
  fillSelect($("solver"), state.metadata.solvers, state.metadata.defaults.solver);
}

function buildAgeInputs() {
  const holder = $("ageInitialGrid");
  holder.innerHTML = "";
  state.metadata.age_labels.forEach((age, idx) => {
    const pop = state.metadata.population_by_age[idx];
    const row = document.createElement("div");
    row.className = "age-row";
    row.innerHTML = `
      <strong>${age} <small>· N≈${fmtCompact(pop, 1)}</small></strong>
      <div class="age-row-fields">
        <label>E₀<input type="number" min="0" step="1" value="0" data-age="${idx}" data-kind="E"></label>
        <label>I₀<input type="number" min="0" step="1" value="1" data-age="${idx}" data-kind="I"></label>
        <label>R₀<input type="number" min="0" step="1" value="0" data-age="${idx}" data-kind="R"></label>
      </div>`;
    holder.appendChild(row);
  });
  holder.querySelectorAll("input").forEach((input) => input.addEventListener("input", validateInitialState));
}

function setInputMode(perAge) {
  state.perAge = perAge;
  $("uniformModeButton").classList.toggle("active", !perAge);
  $("ageModeButton").classList.toggle("active", perAge);
  $("uniformInitials").classList.toggle("hidden", perAge);
  $("ageInitialGrid").classList.toggle("hidden", !perAge);
  validateInitialState();
}

function readInitial(kind) {
  if (!state.perAge) return Number($(`initial${kind}`).value);
  return [...document.querySelectorAll(`[data-kind="${kind}"]`)].map((el) => Number(el.value));
}

function expandedInitial(kind) {
  const raw = readInitial(kind);
  if (Array.isArray(raw)) return raw;
  return Array(16).fill(raw);
}

function validateInitialState() {
  if (!state.metadata) return true;
  const e = expandedInitial("E");
  const i = expandedInitial("I");
  const r = expandedInitial("R");
  const bad = e.findIndex((_, idx) => e[idx] + i[idx] + r[idx] > state.metadata.population_by_age[idx]);
  const note = $("initialValidation");
  if (bad >= 0) {
    note.textContent = `Erreur : E₀+I₀+R₀ dépasse N pour ${state.metadata.age_labels[bad]}.`;
    note.classList.add("error");
    return false;
  }
  note.classList.remove("error");
  note.textContent = state.perAge
    ? "Chaque ligne est contrôlée par rapport à la population de sa classe."
    : "Valeurs identiques dans chaque classe d'âge.";
  return true;
}

function requestPayload() {
  return {
    t_end: Number($("tEnd").value),
    output_step_days: Number($("outputStep").value),
    beta: Number($("beta").value),
    gammaE: Number($("gammaE").value),
    gammaI: Number($("gammaI").value),
    initial_exposed_per_age: readInitial("E"),
    initial_infectious_per_age: readInitial("I"),
    initial_recovered_per_age: readInitial("R"),
    contact_set: $("contactSet").value,
    context: $("simulationContext").value,
    solver: $("solver").value,
  };
}

function resetDefaults() {
  const d = state.metadata.defaults;
  $("tEnd").value = d.t_end;
  $("outputStep").value = d.output_step_days;
  $("beta").value = d.beta;
  $("gammaE").value = d.gammaE;
  $("gammaI").value = d.gammaI;
  $("initialE").value = d.initial_exposed_per_age;
  $("initialI").value = d.initial_infectious_per_age;
  $("initialR").value = d.initial_recovered_per_age;
  $("contactSet").value = d.contact_set;
  $("solver").value = d.solver;
  buildAgeInputs();
  setInputMode(false);
  populateContextSelectors(true);
  $("simulationContext").value = d.context;
  $("contextSelect").value = d.context;
  updateHorizonLabel();
}

function updateHorizonLabel() {
  const days = Number($("tEnd").value);
  $("headerHorizon").textContent = Number.isFinite(days) ? `${fmtNumber(days, 0)} jours` : "—";
}

async function loadHeatmap() {
  const contactSet = $("contactSet").value;
  const context = $("contextSelect").value;
  const data = await fetchJSON(`/api/v1/contacts?contact_set=${encodeURIComponent(contactSet)}&context=${encodeURIComponent(context)}`);
  renderHeatmap(data);
}

function renderHeatmap(data) {
  const holder = $("heatmap");
  const table = document.createElement("table");
  table.className = "heatmap";
  const max = Math.max(data.max_value || 1, 1e-9);
  const head = document.createElement("tr");
  head.innerHTML = `<th>âge ↓ / →</th>` + data.age_labels.map((age) => `<th>${age}</th>`).join("");
  table.appendChild(head);
  data.matrix.forEach((row, i) => {
    const tr = document.createElement("tr");
    const label = document.createElement("th");
    label.textContent = data.age_labels[i];
    tr.appendChild(label);
    row.forEach((value, j) => {
      const td = document.createElement("td");
      const ratio = Math.max(0, Math.min(1, value / max));
      const alpha = 0.07 + ratio * 0.88;
      td.style.background = `rgba(239, 43, 19, ${alpha})`;
      td.style.color = ratio > 0.55 ? "white" : "#221d1a";
      td.textContent = Number(value).toFixed(value >= 10 ? 1 : 2);
      td.title = `${data.age_labels[i]} → ${data.age_labels[j]} : ${Number(value).toFixed(3)} contact(s)/jour`;
      tr.appendChild(td);
    });
    table.appendChild(tr);
  });
  holder.innerHTML = "";
  holder.appendChild(table);
  $("heatmapNote").textContent = `${data.contact_set_label} · ${data.context_label}. Le contexte affiché peut être exploré indépendamment du contexte simulé.`;
}

function drawSparkline(canvas, values, stroke = "#ef2b13") {
  if (!canvas || !values || values.length < 2) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(100, Math.floor(rect.width || 220));
  const height = Math.max(25, Math.floor(rect.height || 36));
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1e-12);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  values.forEach((value, idx) => {
    const x = (idx / (values.length - 1)) * (width - 2) + 1;
    const y = height - 2 - ((value - min) / span) * (height - 5);
    if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function rollingIncidence7d(curves, gammaE, population) {
  const t = curves.time_days;
  const E = curves.E;
  const out = [];
  for (let idx = 0; idx < t.length; idx++) {
    const lower = t[idx] - 7;
    let total = 0;
    for (let j = 1; j <= idx; j++) {
      if (t[j] < lower) continue;
      const leftT = Math.max(t[j - 1], lower);
      const rightT = t[j];
      if (rightT <= leftT) continue;
      const denom = Math.max(t[j] - t[j - 1], 1e-12);
      const fraction = (leftT - t[j - 1]) / denom;
      const eLeft = E[j - 1] + fraction * (E[j] - E[j - 1]);
      total += gammaE * 0.5 * (eLeft + E[j]) * (rightT - leftT);
    }
    out.push(100000 * total / population);
  }
  return out;
}

function renderKpis(result) {
  const k = result.kpis;
  $("rtKpi").textContent = fmtNumber(k.r_effective_final_derived, 3);
  $("peakInfectious").textContent = fmtCompact(k.peak_infectious, 2);
  $("peakDay").textContent = `Jour du pic : ${fmtNumber(k.peak_day, 1)}`;
  $("incidence7d").textContent = fmtNumber(k.incidence_7d_per_100k, 1);
  $("attackRate").textContent = `${fmtNumber(k.attack_rate_percent, 2)} %`;
  $("risk65").textContent = `${fmtNumber(k.attack_rate_65plus_percent, 2)} %`;
  $("risk65Rule").style.width = `${Math.max(0, Math.min(100, k.attack_rate_65plus_percent))}%`;
  $("cumulativeIncidence").textContent = fmtCompact(k.cumulative_incidence, 2);
  $("infectiousFinal").textContent = fmtCompact(k.infectious_final, 2);
  $("mortalityRemoval").textContent = fmtCompact(k.cumulative_mortality_removal, 2);
  $("massBalance").textContent = Number(result.quality.mass_balance_relative_error).toExponential(2);
  $("rtInitial").textContent = fmtNumber(k.r_effective_initial_derived, 3);
  $("rtPeak").textContent = fmtNumber(k.r_effective_peak_derived, 3);
  $("solverUsed").textContent = result.scenario.solver;

  drawSparkline($("rtSparkline"), result.curves.R_effective_derived || [], "#ef2b13");
  drawSparkline($("infectiousSparkline"), result.curves.I || [], "#ef2b13");
  drawSparkline(
    $("incidenceSparkline"),
    rollingIncidence7d(result.curves, result.inputs.gammaE, state.metadata.population_total),
    "#ef2b13",
  );
}

function renderWarnings(result) {
  const holder = $("warnings");
  holder.innerHTML = "";
  const baseline = [
    { text: "La pression hospitalière n'est pas calculée par ce SEIR : aucune valeur n'est inventée dans l'interface.", cls: "info" },
    { text: "Les résultats sont simulés et ne correspondent pas à des cas confirmés observés.", cls: "info" },
  ];
  [...baseline, ...result.warnings.map((text) => ({ text, cls: "" }))].forEach((item) => {
    const div = document.createElement("div");
    div.className = `warning ${item.cls}`.trim();
    div.textContent = item.text;
    holder.appendChild(div);
  });
}

function renderReading(result) {
  const k = result.kpis;
  $("scenarioChip").textContent = `${result.scenario.contact_set_label} · ${result.scenario.context_label} · ${fmtNumber(result.scenario.horizon_days)} j`;
  const items = [
    `Le maximum d'infectieux simulés est ${fmtNumber(k.peak_infectious)} au jour ${fmtNumber(k.peak_day, 1)}.`,
    `À la fin de l'horizon, le taux d'attaque national simulé est ${fmtNumber(k.attack_rate_percent, 2)} %.`,
    `Chez les 65–79 ans, le taux d'attaque pondéré simulé est ${fmtNumber(k.attack_rate_65plus_percent, 2)} %.`,
  ];
  if (k.r_effective_final_derived !== null && k.r_effective_final_derived !== undefined) {
    const relation = k.r_effective_final_derived > 1 ? "supérieur à 1" : k.r_effective_final_derived < 1 ? "inférieur à 1" : "proche de 1";
    items.push(`Le R effectif dérivé à T est ${relation} (${fmtNumber(k.r_effective_final_derived, 3)}). Il reste un diagnostic dérivé à valider scientifiquement.`);
  }
  if (result.scenario.context !== "all") {
    items.push(`Le contexte « ${result.scenario.context_label} » est isolé : ce scénario ne représente pas l'ensemble des interactions sociales.`);
  }
  const holder = $("readingList");
  holder.innerHTML = "";
  items.forEach((text, idx) => {
    const row = document.createElement("div");
    row.innerHTML = `<span>${idx + 1}</span><p>${text}</p>`;
    holder.appendChild(row);
  });
}

function renderAgeRisk(result) {
  const risk = result.risk_by_age;
  const max = Math.max(...risk.attack_rate_percent, 1);
  const holder = $("ageRiskBars");
  holder.innerHTML = "";
  risk.age_labels.forEach((age, i) => {
    const row = document.createElement("div");
    row.className = "age-bar-row";
    row.innerHTML = `
      <span>${age}</span>
      <div class="age-bar-track"><div class="age-bar-fill" style="width:${Math.max(0, Math.min(100, 100 * risk.attack_rate_percent[i] / max))}%"></div></div>
      <span class="age-bar-value">${fmtNumber(risk.attack_rate_percent[i], 1)} %</span>`;
    holder.appendChild(row);
  });
}

function renderSEIRChart(curves) {
  const canvas = $("seirChart");
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(650, Math.floor(rect.width || 900));
  const H = 355;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const pad = { l: 63, r: 16, t: 14, b: 34 };
  const plotW = W - pad.l - pad.r, plotH = H - pad.t - pad.b;
  ctx.clearRect(0, 0, W, H);
  const series = [
    ["S", curves.S, "#67615d"],
    ["E", curves.E, "#d48d13"],
    ["I", curves.I, "#ef2b13"],
    ["R", curves.R, "#32806b"],
  ];
  const maxY = Math.max(...series.flatMap(([, values]) => values), 1);
  const minT = curves.time_days[0], maxT = curves.time_days[curves.time_days.length - 1];
  const x = (t) => pad.l + ((t - minT) / Math.max(maxT - minT, 1)) * plotW;
  const y = (v) => pad.t + plotH - (v / maxY) * plotH;

  ctx.strokeStyle = "#ddd8d4";
  ctx.lineWidth = 1;
  ctx.font = "9px system-ui";
  ctx.fillStyle = "#6e6863";
  for (let i = 0; i <= 4; i++) {
    const yy = pad.t + plotH * i / 4;
    ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(W - pad.r, yy); ctx.stroke();
    const value = maxY * (1 - i / 4);
    ctx.fillText(fmtCompact(value, 1), 5, yy + 3);
  }
  for (let i = 0; i <= 5; i++) {
    const t = minT + (maxT - minT) * i / 5;
    const xx = x(t);
    ctx.fillText(`${Math.round(t)} j`, xx - 9, H - 9);
  }

  series.forEach(([, values, color]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    values.forEach((v, idx) => {
      const xx = x(curves.time_days[idx]), yy = y(v);
      if (idx === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
  });
}

function updateLastUpdated() {
  const now = new Date();
  $("lastUpdated").textContent = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

async function runSimulation(event) {
  if (event) event.preventDefault();
  const button = $("runButton");
  const message = $("formMessage");
  message.classList.remove("error");

  if (!validateInitialState()) {
    message.textContent = "Corrigez les conditions initiales avant de lancer la simulation.";
    message.classList.add("error");
    return;
  }

  button.disabled = true;
  button.textContent = "Calcul…";
  message.textContent = "Simulation en cours côté FastAPI.";
  try {
    const result = await fetchJSON("/api/v1/national/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestPayload()),
    });
    state.lastResult = result;
    renderKpis(result);
    renderWarnings(result);
    renderReading(result);
    renderAgeRisk(result);
    renderSEIRChart(result.curves);

    $("contextSelect").value = contextsFor($("contactSet").value).some((x) => x.value === result.scenario.context)
      ? result.scenario.context
      : $("contextSelect").value;
    await loadHeatmap();

    updateLastUpdated();
    $("headerHorizon").textContent = `${fmtNumber(result.scenario.horizon_days)} jours`;
    $("exportButton").disabled = false;
    message.textContent = `Scénario calculé : ${result.scenario.contact_set_label} · ${result.scenario.context_label}.`;
    setStatus("API connectée · simulation terminée", true);
  } catch (err) {
    message.textContent = err.message;
    message.classList.add("error");
    setStatus("Erreur API", false);
  } finally {
    button.disabled = false;
    button.textContent = "Lancer la simulation";
  }
}

function exportResult() {
  if (!state.lastResult) return;
  const blob = new Blob([JSON.stringify(state.lastResult, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `epimap-national-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function copyParams() {
  const message = $("formMessage");
  try {
    await navigator.clipboard.writeText(JSON.stringify(requestPayload(), null, 2));
    message.textContent = "Paramètres copiés dans le presse-papiers.";
    message.classList.remove("error");
  } catch {
    message.textContent = "Impossible d'accéder au presse-papiers depuis ce navigateur.";
    message.classList.add("error");
  }
}

const helpContent = {
  "contact-set": {
    title: "Jeu de matrices de contacts",
    text: "Le jeu sélectionné fournit les nombres moyens de contacts entre classes d'âge. Normal, 0,45 m, 1,22 m et 2,00 m proviennent du jeu SFM; POLYMOD est une autre source de matrices. Changer ce choix modifie réellement le calcul SEIR.",
  },
  context: {
    title: "Contexte social simulé",
    text: "Avec « Tous les contextes », les matrices des contextes disponibles sont agrégées, comme dans le scénario statique du package. Choisir Écoles, Travail, Ménages, etc. isole volontairement ce contexte. Ce n'est donc pas un simple filtre d'affichage.",
  },
  beta: {
    title: "β — probabilité de transmission par contact",
    text: "β multiplie la force d'infection λᵢ. Une valeur plus élevée augmente la transmission par contact dans le modèle. La valeur par défaut 0,0962 vient des paramètres fournis avec le modèle; elle doit être validée pour tout usage opérationnel.",
  },
  gammaE: {
    title: "γE — passage de E vers I",
    text: "γE est le taux auquel les personnes exposées deviennent infectieuses. Le package utilise 1/14 jour⁻¹ par défaut. Son inverse donne une échelle de temps moyenne associée au compartiment E dans ce modèle.",
  },
  gammaI: {
    title: "γI — récupération",
    text: "γI est le taux de passage du compartiment infectieux I vers le compartiment rétabli R. Il faut l'interpréter avec les autres sorties du modèle, notamment le retrait lié à αᵢ, car le modèle fourni ne possède pas de compartiment D.",
  },
};

function openHelp(key) {
  const content = helpContent[key];
  if (!content) return;
  $("helpTitle").textContent = content.title;
  $("helpText").textContent = content.text;
  $("helpDialog").showModal();
}

async function boot() {
  try {
    const health = await fetchJSON("/health");
    if (health.status !== "ok") throw new Error("API indisponible");
    state.metadata = await fetchJSON("/api/v1/model/metadata");
    populateContactSets();
    populateSolvers();
    buildAgeInputs();
    setInputMode(false);
    updateHorizonLabel();
    setStatus("API connectée", true);
    await runSimulation();
  } catch (err) {
    setStatus("API indisponible", false);
    $("formMessage").textContent = err.message;
    $("formMessage").classList.add("error");
  }
}

$("simulationForm").addEventListener("submit", runSimulation);
$("resetButton").addEventListener("click", () => { resetDefaults(); runSimulation(); });
$("copyParamsButton").addEventListener("click", copyParams);
$("exportButton").addEventListener("click", exportResult);
$("contactSet").addEventListener("change", async () => {
  populateContextSelectors(false);
  $("simulationContext").value = "all";
  $("contextSelect").value = "all";
  await loadHeatmap();
});
$("simulationContext").addEventListener("change", () => {
  const chosen = $("simulationContext").value;
  if (contextsFor($("contactSet").value).some((x) => x.value === chosen)) $("contextSelect").value = chosen;
});
$("contextSelect").addEventListener("change", loadHeatmap);
$("uniformModeButton").addEventListener("click", () => setInputMode(false));
$("ageModeButton").addEventListener("click", () => setInputMode(true));
[$("initialE"), $("initialI"), $("initialR")].forEach((input) => input.addEventListener("input", validateInitialState));
$("tEnd").addEventListener("input", updateHorizonLabel);
$("toggleGuide").addEventListener("click", () => $("toggleGuide").closest(".guided-strip").classList.add("hidden"));
document.querySelectorAll("[data-help]").forEach((button) => button.addEventListener("click", () => openHelp(button.dataset.help)));
$("helpClose").addEventListener("click", () => $("helpDialog").close());
$("helpDialog").addEventListener("click", (event) => {
  if (event.target === $("helpDialog")) $("helpDialog").close();
});
window.addEventListener("resize", () => {
  if (!state.lastResult) return;
  renderSEIRChart(state.lastResult.curves);
  renderKpis(state.lastResult);
});

boot();
