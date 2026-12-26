/* Histone Modification Explorer front end. No framework: plain JS + Plotly.
   Live data comes from the Rust API; every view degrades to a message when
   the API is unreachable. */

const API =
  new URLSearchParams(location.search).get("api") ||
  localStorage.getItem("explorer_api") ||
  "https://api.raghuramesh.com";
if (new URLSearchParams(location.search).get("api")) {
  localStorage.setItem("explorer_api", API);
}

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (x, d = 2) => (typeof x === "number" && isFinite(x) ? x.toFixed(d) : x);

async function jget(path) {
  const r = await fetch(API + path);
  if (!r.ok) throw new Error((await r.text()).slice(0, 200));
  return r.json();
}

function setOnline(ok, detail) {
  const el = $("#status");
  el.className = "status " + (ok ? "online" : "offline");
  el.textContent = ok
    ? `live API: ${API}`
    : `live API offline (${detail || "unreachable"}); views that need data are unavailable`;
}

// ---------------------------------------------------------------- tabs
const tabs = ["gene", "diff", "cons", "peaks", "qc"];
const loaded = {};
$("#tabs").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  tabs.forEach((t) => {
    $(`#tab-${t}`).hidden = t !== btn.dataset.tab;
    $(`#tabs button[data-tab="${t}"]`).classList.toggle("active", t === btn.dataset.tab);
  });
  if (!loaded[btn.dataset.tab]) {
    loaded[btn.dataset.tab] = true;
    initTab(btn.dataset.tab);
  }
});

function initTab(name) {
  if (name === "diff") initDiff();
  if (name === "cons") initCons();
  if (name === "peaks") initPeaks();
  if (name === "qc") initQC();
}

// ---------------------------------------------------------------- gene
let geneTimer = null;
$("#gene-name").addEventListener("input", () => {
  clearTimeout(geneTimer);
  const q = $("#gene-name").value.trim();
  if (q.length < 2) return;
  geneTimer = setTimeout(async () => {
    try {
      const d = await jget(`/api/gene?gene=${encodeURIComponent(q)}&organism=${$("#gene-organism").value}`);
      if (d.matches) {
        $("#gene-suggestions").innerHTML = d.matches.map((m) => `<option value="${esc(m)}">`).join("");
      }
    } catch (e) { /* suggestion fetch is best effort */ }
  }, 250);
});

$("#gene-go").addEventListener("click", searchGene);
$("#gene-name").addEventListener("keydown", (e) => e.key === "Enter" && searchGene());

async function searchGene() {
  const gene = $("#gene-name").value.trim();
  const organism = $("#gene-organism").value;
  if (!gene) return;
  $("#gene-result").innerHTML = '<p class="hint">loading…</p>';
  $("#gene-chart").innerHTML = "";
  $("#gene-tables").innerHTML = "";
  let d;
  try {
    d = await jget(`/api/gene?gene=${encodeURIComponent(gene)}&organism=${organism}`);
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
    $("#gene-result").innerHTML = '<p class="hint">API unreachable.</p>';
    return;
  }
  if (d.matches) {
    $("#gene-result").innerHTML =
      `<p class="hint">No exact match. Did you mean: ${d.matches.map((m) => `<a href="#" onclick="document.querySelector('#gene-name').value='${esc(m)}';searchGene();return false;">${esc(m)}</a>`).join(", ")}?</p>`;
    return;
  }
  renderGene(d, organism);
}

function renderGene(d, organism) {
  const g = d.gene;
  const db = organism === "rat" ? "rn6" : "hg38";
  const ucsc = `https://genome.ucsc.edu/cgi-bin/hgTracks?db=${db}&position=${g.chrom}%3A${g.start}-${g.end}`;
  let orth = "";
  if (d.ortholog) {
    orth = `ortholog <a href="#" onclick="document.querySelector('#gene-organism').value='human';document.querySelector('#gene-name').value='${esc(d.ortholog.human_symbol)}';searchGene();return false;">${esc(d.ortholog.human_symbol)}</a>`;
  }
  $("#gene-result").innerHTML = `
    <div class="gene-head">
      <span class="sym">${esc(g.name)}</span>
      <span class="coords">${esc(g.gene_id)} · ${esc(g.chrom)}:${g.start.toLocaleString()}-${g.end.toLocaleString()} (${esc(g.strand)})</span>
      ${d.conserved_overlaps ? `<span class="badge-cons">${d.conserved_overlaps} conserved regions at ${esc(d.ortholog ? d.ortholog.human_symbol : "")}</span>` : ""}
      ${orth ? `<span class="sub">${orth}</span>` : ""}
      <a href="${ucsc}" target="_blank" rel="noopener">UCSC</a>
    </div>`;

  // signal bar chart: one group per track, two bars (promoter, body)
  const tracks = d.signal_tracks || [];
  const shortLabel = (t) => t.replace(/^rat_sc__|^rat_ol__|^human_/, "").replace(/__signal$/, "");
  const byType = { promoter: {}, body: {} };
  (d.regions || []).forEach((r) => {
    (r.means || []).forEach((v, i) => {
      byType[r.type] = byType[r.type] || {};
      byType[r.type][tracks[i]] = v;
    });
  });
  if (tracks.length) {
    const plotDiv = $("#gene-chart");
    const data = ["promoter", "body"].map((type) => ({
      name: type === "promoter" ? "promoter (TSS ±2kb)" : "gene body",
      type: "bar",
      x: tracks.map(shortLabel),
      y: tracks.map((t) => (byType[type] && byType[type][t]) || 0),
    }));
    Plotly.newPlot(plotDiv, data, {
      barmode: "group",
      margin: { t: 10, b: 90, l: 50, r: 20 },
      xaxis: { tickangle: -35 },
      yaxis: { title: "mean signal (track units)" },
      plot_bgcolor: "rgba(0,0,0,0)",
      paper_bgcolor: "rgba(0,0,0,0)",
      font: { color: "#a8a29e", size: 11 },
    }, { responsive: true, displayModeBar: false });
  }

  // peaks + contrast tables
  let html = "";
  if ((d.peaks || []).length) {
    html += `<p class="sub">Peaks within the gene span ±5 kb:</p>
      <table class="data"><thead><tr><th>mark</th><th>condition</th><th>overlapping peaks</th></tr></thead><tbody>`;
    d.peaks.forEach((p) => {
      html += `<tr><td>${esc(p.mark)}</td><td>${esc(p.condition)}</td><td>${p.n_overlapping}</td></tr>`;
    });
    html += "</tbody></table>";
  }
  if ((d.contrast_calls || []).length) {
    html += `<p class="sub">Differential calls:</p>
      <table class="data"><thead><tr><th>contrast</th><th>region</th><th>log2 FC</th><th>q</th><th>call</th></tr></thead><tbody>`;
    d.contrast_calls.forEach((c) => {
      html += `<tr><td>${esc(c.contrast)}</td><td>${esc(c.type)}</td><td>${fmt(c.lfc, 1)}</td><td>${c.q.toExponential(1)}</td><td class="${esc(c.call)}">${esc(c.call)}</td></tr>`;
    });
    html += "</tbody></table>";
  }
  if (!html) html = '<p class="sub">No overlapping peaks or differential calls for this gene.</p>';
  $("#gene-tables").innerHTML = html;
}

// ---------------------------------------------------------------- differential
let diffOffset = 0;
async function initDiff() {
  try {
    const d = await jget("/api/contrast/names");
    $("#diff-contrast").innerHTML = d.contrasts.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    setOnline(true);
    loadDiff(true);
  } catch (e) {
    setOnline(false, e.message);
  }
}
$("#diff-go").addEventListener("click", () => loadDiff(true));
$("#diff-more").addEventListener("click", () => loadDiff(false));
$("#diff-csv").addEventListener("click", exportDiff);

function diffParams() {
  const p = new URLSearchParams();
  p.set("contrast", $("#diff-contrast").value);
  if ($("#diff-call").value) p.set("call", $("#diff-call").value);
  if ($("#diff-search").value.trim()) p.set("search", $("#diff-search").value.trim());
  // the ortholog filter applies to rat gene-level contrasts; human
  // peak-level rows carry no gene symbol
  if ($("#diff-orth").checked && $("#diff-contrast").value.startsWith("rat_")) {
    p.set("orthologs_only", "true");
  }
  return p;
}

async function loadDiff(reset) {
  if (reset) diffOffset = 0;
  const p = diffParams();
  p.set("limit", "100");
  p.set("offset", String(diffOffset));
  let d;
  try {
    d = await jget(`/api/contrast?${p.toString()}`);
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
    return;
  }
  $("#diff-stats").innerHTML = [
    `<span class="chip"><b>${d.total.toLocaleString()}</b> regions tested</span>`,
    `<span class="chip"><b>${(d.counts.gained || 0).toLocaleString()}</b> gained</span>`,
    `<span class="chip"><b>${(d.counts.lost || 0).toLocaleString()}</b> lost</span>`,
    `<span class="chip"><b>${(d.counts.ns || 0).toLocaleString()}</b> not significant</span>`,
  ].join("");

  const colors = { gained: "#0f766e", lost: "#b91c1c", ns: "#a8a29e" };
  Plotly.newPlot($("#volcano"), [
    {
      type: "scattergl", mode: "markers",
      x: d.volcano_points.map((pt) => pt[0]),
      y: d.volcano_points.map((pt) => pt[1]),
      marker: { size: 3.5, color: d.volcano_points.map((pt) => colors[pt[2]] || "#a8a29e"), opacity: 0.6 },
    },
  ], {
    margin: { t: 10, b: 45, l: 55, r: 20 },
    xaxis: { title: "log2 fold change" },
    yaxis: { title: "-log10 q" },
    plot_bgcolor: "rgba(0,0,0,0)",
    paper_bgcolor: "rgba(0,0,0,0)",
    font: { color: "#a8a29e", size: 11 },
  }, { responsive: true, displayModeBar: false });

  const body = $("#diff-table tbody");
  if (reset) body.innerHTML = "";
  d.rows.forEach((r) => {
    body.insertAdjacentHTML("beforeend",
      `<tr><td>${esc(r.gene || r.region_id)}</td><td>${esc(r.type)}</td><td>${fmt(r.lfc, 1)}</td>` +
      `<td>${r.q ? r.q.toExponential(1) : "-"}</td><td class="${esc(r.call)}">${esc(r.call)}</td>` +
      `<td>${fmt(r.mean_ref, 2)}</td><td>${fmt(r.mean_tgt, 2)}</td><td>${r.has_ortholog ? "✓" : ""}</td></tr>`);
  });
  diffOffset += d.rows.length;
  $("#diff-more").style.display = d.rows.length < 100 ? "none" : "inline-block";
  window._lastDiff = d;
}

function exportDiff() {
  const d = window._lastDiff;
  if (!d) return;
  const lines = ["gene,region,lfc,q,call,mean_ref,mean_tgt,ortholog"];
  d.rows.forEach((r) => lines.push([r.gene || r.region_id, r.type, r.lfc, r.q, r.call, r.mean_ref, r.mean_tgt, r.has_ortholog ? "yes" : ""].join(",")));
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "contrast_export.csv";
  a.click();
}

// ---------------------------------------------------------------- conservation
async function initCons() {
  let stats;
  try {
    stats = await jget("/api/conservation");
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
    return;
  }
  const body = $("#cons-table tbody");
  const pairOptions = [];
  const markOptions = {};
  Object.entries(stats.pairs || {}).forEach(([pair, marks]) => {
    Object.entries(marks).forEach(([mark, s]) => {
      if (!markOptions[pair]) markOptions[pair] = [];
      markOptions[pair].push(mark);
      if (s.status !== "ok") {
        body.insertAdjacentHTML("beforeend",
          `<tr><td>${esc(pair)}</td><td>${esc(mark)}</td><td colspan="7" class="ns">PENDING (${esc(s.status)})</td></tr>`);
        return;
      }
      body.insertAdjacentHTML("beforeend",
        `<tr><td>${esc(pair)}</td><td>${esc(mark)}</td><td>${s.rat_peaks.toLocaleString()}</td>` +
        `<td>${s.lifted_peaks.toLocaleString()} (${s.lift_rate}%)</td>` +
        `<td>${s.conserved.toLocaleString()}</td><td><b>${(s.conserved_frac_of_lifted * 100).toFixed(1)}%</b></td>` +
        `<td>${s.reverse_lift_rate}%</td><td>${(s.human_coverage * 100).toFixed(1)}%</td>` +
        `<td>${s.binom_p.toExponential(1)}</td></tr>`);
    });
    pairOptions.push(pair);
  });
  $("#cons-pair").innerHTML = pairOptions.map((p) => `<option>${esc(p)}</option>`).join("");
  const fillMarks = () => {
    const pair = $("#cons-pair").value;
    $("#cons-mark").innerHTML = (markOptions[pair] || []).map((m) => `<option>${esc(m)}</option>`).join("");
    updateConsBedLink();
  };
  fillMarks();
  $("#cons-pair").addEventListener("change", fillMarks);
  $("#cons-go").addEventListener("click", loadConsRegions);
  updateConsBedLink();
}

function updateConsBedLink() {
  $("#cons-bed").href = `${API}/api/conservation/bed?pair=${encodeURIComponent($("#cons-pair").value)}&mark=${encodeURIComponent($("#cons-mark").value)}`;
}

async function loadConsRegions() {
  const p = new URLSearchParams();
  p.set("pair", $("#cons-pair").value);
  p.set("mark", $("#cons-mark").value);
  p.set("chrom", $("#cons-chrom").value.trim());
  p.set("start", $("#cons-start").value || "0");
  p.set("end", $("#cons-end").value || String(250000000));
  p.set("limit", "300");
  let d;
  try {
    d = await jget(`/api/conservation/regions?${p.toString()}`);
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
    return;
  }
  const body = $("#cons-regions tbody");
  body.innerHTML = "";
  (d.regions || []).forEach((r) => {
    const names = String(r.name).split("|");
    body.insertAdjacentHTML("beforeend",
      `<tr><td>${esc(r.chrom)}</td><td>${r.start.toLocaleString()}</td><td>${r.end.toLocaleString()}</td>` +
      `<td>${esc(names[0])}</td><td>${esc(names[names.length - 1])}</td><td>${r.score}</td></tr>`);
  });
}

// ---------------------------------------------------------------- peaks
async function initPeaks() {
  let d;
  try {
    d = await jget("/api/tracks");
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
    return;
  }
  const peaks = (d.tracks || []).filter((t) => t.kind === "peaks");
  $("#peaks-track").innerHTML = peaks
    .map((t) => `<option value="${esc(t.id)}">${esc(t.id)}</option>`)
    .join("");
  updatePeaksBedLink();
  $("#peaks-go").addEventListener("click", loadPeaks);
  $("#peaks-track").addEventListener("change", updatePeaksBedLink);
}

function updatePeaksBedLink() {
  $("#peaks-bed").href = `${API}/api/peaks/bed?track=${encodeURIComponent($("#peaks-track").value)}`;
}

async function loadPeaks() {
  const p = new URLSearchParams();
  p.set("track", $("#peaks-track").value);
  p.set("chrom", $("#peaks-chrom").value.trim());
  p.set("start", $("#peaks-start").value || "0");
  p.set("end", $("#peaks-end").value || String(250000000));
  p.set("limit", "300");
  let d;
  try {
    d = await jget(`/api/peaks?${p.toString()}`);
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
    return;
  }
  $("#peaks-meta").innerHTML = `<span class="chip"><b>${d.total.toLocaleString()}</b> peaks in track</span>`;
  const body = $("#peaks-table tbody");
  body.innerHTML = "";
  (d.peaks || []).forEach((r) => {
    body.insertAdjacentHTML("beforeend",
      `<tr><td>${esc(r.chrom)}</td><td>${r.start.toLocaleString()}</td><td>${r.end.toLocaleString()}</td><td>${esc(r.name)}</td><td>${fmt(r.score, 0)}</td></tr>`);
  });
}

// ---------------------------------------------------------------- qc
async function initQC() {
  let d;
  try {
    d = await jget("/api/qc");
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
    return;
  }
  const body = $("#qc-tracks tbody");
  (d.tracks || []).forEach((t) => {
    body.insertAdjacentHTML("beforeend",
      `<tr><td>${esc(t.id)}</td><td>${esc(t.dataset)}</td><td>${esc(t.mark || "-")}</td>` +
      `<td>${esc(t.condition || "-")}</td><td>${(t.n_records || 0).toLocaleString()}</td><td>${esc(t.series || "-")}</td></tr>`);
  });
  $("#qc-notes").innerHTML = (d.notes || []).map((n) => `<li>${esc(n)}</li>`).join("");
}

// ---------------------------------------------------------------- boot
(async () => {
  try {
    await jget("/healthz");
    setOnline(true);
  } catch (e) {
    setOnline(false, e.message);
  }
})();
