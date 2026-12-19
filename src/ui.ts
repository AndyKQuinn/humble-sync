/** The single page served at /. Plain HTML, CSS and a little JavaScript; no build step. */
export function renderPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Humble Sort</title>
<style>
  :root { --ink:#1d2433; --muted:#6b7385; --line:#e3e6ec; --bg:#f5f6f8; --card:#fff; --accent:#2f6fed; --good:#1f9d55; --warn:#b7791f; --bad:#c53030; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color:var(--ink); background:var(--bg); }
  header { background:#fff; border-bottom:1px solid var(--line); padding:18px 28px; display:flex; align-items:center; gap:14px; }
  header h1 { font-size:20px; margin:0; }
  header .sub { color:var(--muted); font-size:14px; }
  .demo { background:#fff4d6; color:#7a5200; border:1px solid #f1d58a; border-radius:999px; padding:2px 10px; font-size:12px; font-weight:600; }
  main { max-width:1080px; margin:0 auto; padding:24px 28px 48px; }
  h2 { font-size:16px; margin:28px 0 10px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px,1fr)); gap:14px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px 18px; }
  .card h3 { margin:0 0 4px; font-size:15px; }
  .card p { margin:4px 0 12px; color:var(--muted); font-size:14px; }
  .step { font-size:12px; font-weight:700; color:var(--accent); letter-spacing:.04em; text-transform:uppercase; }
  button { font:inherit; border:1px solid var(--line); background:#fff; color:var(--ink); padding:7px 14px; border-radius:8px; cursor:pointer; }
  button:hover { border-color:#c7ccd6; }
  button.primary { background:var(--accent); border-color:var(--accent); color:#fff; font-weight:600; }
  button:disabled { opacity:.45; cursor:not-allowed; }
  .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  .check { font-size:14px; color:var(--muted); display:flex; gap:6px; align-items:center; margin-bottom:10px; }
  .stats { display:grid; grid-template-columns:repeat(auto-fit, minmax(140px,1fr)); gap:10px; margin-top:18px; }
  .stat { background:#fff; border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
  .stat b { display:block; font-size:22px; }
  .stat span { color:var(--muted); font-size:13px; }
  .badge { display:inline-block; font-size:12px; font-weight:600; padding:1px 8px; border-radius:999px; background:#eef0f4; color:var(--muted); }
  .badge.redeemed, .badge.done, .badge.success { background:#e3f6ea; color:var(--good); }
  .badge.pending, .badge.waiting { background:#fdf1dc; color:var(--warn); }
  .badge.failed, .badge.invalid { background:#fde4e4; color:var(--bad); }
  .badge.none, .badge.off { background:#eef0f4; color:var(--muted); }
  table { width:100%; border-collapse:collapse; background:#fff; border:1px solid var(--line); border-radius:10px; overflow:hidden; font-size:14px; }
  th, td { text-align:left; padding:9px 12px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { background:#fafbfc; font-size:12px; text-transform:uppercase; letter-spacing:.04em; color:var(--muted); }
  tr:last-child td { border-bottom:none; }
  td.mono { font-family: ui-monospace, Menlo, monospace; font-size:13px; }
  .muted { color:var(--muted); }
  .toolbar { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; flex-wrap:wrap; }
  input[type=search] { font:inherit; padding:7px 10px; border:1px solid var(--line); border-radius:8px; width:260px; }
  .toast { position:fixed; bottom:20px; left:50%; transform:translateX(-50%); background:var(--ink); color:#fff; padding:10px 16px; border-radius:10px; font-size:14px; box-shadow:0 6px 20px rgba(0,0,0,.2); display:none; max-width:90vw; }
  footer { margin-top:32px; color:var(--muted); font-size:13px; display:flex; gap:16px; flex-wrap:wrap; }
  footer a { color:var(--accent); }
  .empty { padding:16px; color:var(--muted); text-align:center; }
  .busy-banner { display:none; align-items:center; gap:10px; background:#e8f0fe; border:1px solid #bcd0fb; color:#1a3d8f; padding:10px 14px; border-radius:10px; margin-bottom:14px; font-weight:600; }
  .spinner { width:16px; height:16px; border:3px solid #bcd0fb; border-top-color:var(--accent); border-radius:50%; animation:spin .8s linear infinite; flex:none; }
  @keyframes spin { to { transform:rotate(360deg); } }
  body.working button { opacity:.45; pointer-events:none; }
  .attention { border-radius:10px; padding:10px 14px; margin-bottom:6px; font-size:14px; }
  .attention.good { background:#e3f6ea; border:1px solid #b9e4c9; color:#176b3b; }
  .attention.bad { background:#fde4e4; border:1px solid #f4b9b9; color:#8f2020; }
  .attention ul { margin:6px 0 0; padding-left:20px; }
  .dot { display:inline-block; width:10px; height:10px; border-radius:50%; background:#c4c9d4; margin-right:8px; vertical-align:baseline; }
  .dot.green { background:var(--good); } .dot.red { background:var(--bad); } .dot.amber { background:#e0a100; }
  .last { font-size:13px; color:var(--muted); margin-top:10px; }
  .tabs { display:flex; gap:4px; border-bottom:1px solid var(--line); margin-bottom:12px; flex-wrap:wrap; }
  .tab { border:1px solid transparent; border-bottom:none; background:none; border-radius:8px 8px 0 0; padding:8px 14px; color:var(--muted); font-weight:600; }
  .tab.active { background:#fff; border-color:var(--line); color:var(--ink); margin-bottom:-1px; padding-bottom:9px; }
  .tab .n { font-weight:400; margin-left:4px; }
  .pager { display:flex; gap:10px; align-items:center; margin-top:10px; }
  .badge.unrevealed { background:#e8f0fe; color:#1a3d8f; }
</style>
</head>
<body>
<header>
  <h1>Humble Sort</h1>
  <span class="sub">Catalog your library, redeem Steam keys, download your files.</span>
  <span id="demo-badge" class="demo" style="display:none">DEMO: fake data</span>
</header>
<main>
  <div class="busy-banner" id="busy"><span class="spinner"></span><span id="busy-text"></span></div>
  <div class="attention good" id="attention">Checking…</div>

  <h2>Accounts</h2>
  <div class="grid">
    <div class="card" id="acct-humble">
      <h3><span class="dot" id="dot-humble"></span>Humble Bundle</h3>
      <p id="status-humble">Checking…</p>
      <div class="row">
        <button onclick="act('/api/connect/humble')">Connect</button>
        <button onclick="act('/api/finish/humble')">Done logging in</button>
      </div>
    </div>
    <div class="card" id="acct-steam">
      <h3><span class="dot" id="dot-steam"></span>Steam</h3>
      <p id="status-steam">Checking…</p>
      <div class="row">
        <button onclick="act('/api/connect/steam')">Connect</button>
        <button onclick="act('/api/finish/steam')">Done logging in</button>
      </div>
    </div>
  </div>

  <h2>Steps</h2>
  <div class="grid">
    <div class="card">
      <div class="step">Step 1</div>
      <h3>Catalog your library</h3>
      <p>Reads your Humble library into this app. Safe to run again.</p>
      <button class="primary" onclick="act('/api/sync')">Sync library</button>
      <div class="last" id="last-sync"></div>
    </div>
    <div class="card">
      <div class="step">Step 2</div>
      <h3>Redeem Steam keys</h3>
      <p>Adds up to 15 keys to Steam. If Steam asks you to wait, the rest stay pending.</p>
      <label class="check"><input type="checkbox" id="confirm-batch" onchange="syncConfirm()"> I'm ready to redeem the next batch</label>
      <button id="redeem-btn" class="primary" disabled onclick="redeem()">Redeem next batch</button>
      <div class="last" id="last-redeem"></div>
    </div>
    <div class="card">
      <div class="step">Step 3</div>
      <h3>Download files</h3>
      <p>Downloads books, comics, audio, and video into your Downloads folder, sorted by type.</p>
      <button class="primary" onclick="act('/api/download-all')">Download all</button>
      <div class="last" id="last-download"></div>
    </div>
  </div>

  <div class="stats" id="stats"></div>

  <h2>Your data</h2>
  <div class="tabs" id="tabs"></div>

  <section id="panel-library">
    <div class="toolbar">
      <input type="search" id="filter" placeholder="Search title or bundle" oninput="pageOf.library = 1; renderItems()">
      <span class="muted" id="item-count"></span>
    </div>
    <table>
      <thead><tr><th>Title</th><th>Bundle</th><th>Contains</th><th>Steam key</th><th>File</th><th></th></tr></thead>
      <tbody id="tb-library"></tbody>
    </table>
    <div class="pager" id="pg-library"></div>
  </section>

  <section id="panel-redeemed">
    <p class="muted" style="margin:0 0 10px">Keys already redeemed on Steam, grouped by the bundle they came from.</p>
    <table>
      <thead><tr><th>Bundle</th><th>Title</th><th>Key</th></tr></thead>
      <tbody id="tb-redeemed"></tbody>
    </table>
    <div class="pager" id="pg-redeemed"></div>
  </section>

  <section id="panel-unredeemed">
    <p class="muted" style="margin:0 0 10px">Duplicates show as separate rows so you can share them. Keys are masked here; only the last 4 characters show.</p>
    <table>
      <thead><tr><th>Title</th><th>Key</th><th>Status</th></tr></thead>
      <tbody id="tb-unredeemed"></tbody>
    </table>
    <div class="pager" id="pg-unredeemed"></div>
  </section>

  <section id="panel-activity">
    <table>
      <thead><tr><th>When</th><th>Event</th><th>Title</th><th>Result</th><th>Detail</th></tr></thead>
      <tbody id="tb-activity"></tbody>
    </table>
    <div class="pager" id="pg-activity"></div>
  </section>

  <footer>
    <a href="/audit-log.csv">Download full audit log (CSV)</a>
    <span id="reset-wrap" style="display:none"><button onclick="resetDemo()">Reset demo data</button></span>
  </footer>
</main>
<div class="toast" id="toast"></div>

<script>
var state = null;
var tab = "library";
var pageOf = { library: 1, redeemed: 1, unredeemed: 1, activity: 1 };
var PER_PAGE = 25;
var TABS = [["library", "Library"], ["unredeemed", "Keys to redeem"], ["redeemed", "Redeemed keys"], ["activity", "Activity"]];
var STEP_NAMES = { sync: "Sync", redeem: "Redeem", download: "Download" };
var busyTimer = null, pollTimer = null, busySince = 0, busyLabel = "";

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function badge(kind, label) { return '<span class="badge ' + esc(kind) + '">' + esc(label) + '</span>'; }
function label(s) { return { redeemed: "Redeemed", pending: "Pending", failed: "Failed", none: "No key", off: "Not offered", success: "Success", invalid: "Rejected", unrevealed: "Not fetched yet" }[s] || s; }
function clock(iso) { return iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""; }

function toast(msg) {
  var t = document.getElementById("toast");
  t.textContent = msg; t.style.display = "block";
  clearTimeout(toast._t); toast._t = setTimeout(function () { t.style.display = "none"; }, 6000);
}

function syncConfirm() {
  document.getElementById("redeem-btn").disabled = !document.getElementById("confirm-batch").checked;
}

async function api(method, url) {
  var r = await fetch(url, { method: method });
  return r.json();
}

async function load() {
  try {
    state = await api("GET", "/api/state");
    render();
  } catch (e) {
    document.getElementById("attention").className = "attention bad";
    document.getElementById("attention").textContent = "Cannot reach Humble Sort. Is it still running? (" + e + ")";
  }
}

function labelFor(url) {
  if (url.indexOf("/api/sync") === 0) return "Syncing your library from Humble (opens a hidden browser, can take a minute)";
  if (url.indexOf("/api/redeem") === 0) return "Redeeming a batch of keys on Steam";
  if (url.indexOf("/api/download") === 0) return "Downloading files";
  if (url.indexOf("/api/connect") === 0) return "Opening the login window";
  if (url.indexOf("/api/finish") === 0) return "Saving your login";
  return "Working";
}

function showBusy(on, text, since) {
  document.body.classList.toggle("working", on);
  var el = document.getElementById("busy");
  el.style.display = on ? "flex" : "none";
  clearInterval(busyTimer);
  if (!on) return;
  busyLabel = text; busySince = since || Date.now();
  var tick = function () {
    document.getElementById("busy-text").textContent = busyLabel + "… " + Math.round((Date.now() - busySince) / 1000) + "s";
  };
  tick(); busyTimer = setInterval(tick, 1000);
}

async function act(url) {
  busyActive = true;
  showBusy(true, labelFor(url));
  try {
    var res = await api("POST", url);
    toast(res.message || (res.ok ? "Done." : "Something went wrong."));
  } catch (e) {
    toast("The request failed: " + e);
  }
  busyActive = false;
  showBusy(false);
  await load();
}

async function redeem() {
  document.getElementById("confirm-batch").checked = false;
  syncConfirm();
  await act("/api/redeem-next?confirm=yes");
}

async function downloadItem(id) { await act("/api/download/" + encodeURIComponent(id)); }

async function resetDemo() {
  if (!confirm("Clear all demo data, the audit log, and downloaded demo files?")) return;
  await act("/api/demo/reset");
}

function setTab(name) { tab = name; renderTabs(); }
function goPage(btn) {
  var name = btn.getAttribute("data-pg");
  pageOf[name] = pageOf[name] + Number(btn.getAttribute("data-d"));
  render();
}

function paged(name, rows, cols, emptyMsg) {
  var pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  if (pageOf[name] > pages) pageOf[name] = pages;
  if (pageOf[name] < 1) pageOf[name] = 1;
  var p = pageOf[name];
  var slice = rows.slice((p - 1) * PER_PAGE, p * PER_PAGE);
  document.getElementById("tb-" + name).innerHTML = slice.length ? slice.join("") : '<tr><td class="empty" colspan="' + cols + '">' + esc(emptyMsg) + '</td></tr>';
  document.getElementById("pg-" + name).innerHTML = rows.length <= PER_PAGE
    ? '<span class="muted">' + rows.length + (rows.length === 1 ? " row" : " rows") + '</span>'
    : '<button data-pg="' + name + '" data-d="-1" onclick="goPage(this)"' + (p <= 1 ? " disabled" : "") + '>Previous</button>' +
      '<span class="muted">Page ' + p + " of " + pages + " · " + rows.length + ' rows</span>' +
      '<button data-pg="' + name + '" data-d="1" onclick="goPage(this)"' + (p >= pages ? " disabled" : "") + '>Next</button>';
}

function renderTabs() {
  var counts = { library: state.items.length, unredeemed: state.unredeemed.length, redeemed: state.redeemed.length, activity: state.activity.length };
  document.getElementById("tabs").innerHTML = TABS.map(function (t) {
    return '<button class="tab' + (t[0] === tab ? " active" : "") + '" onclick="setTab(&quot;' + t[0] + '&quot;)">' + esc(t[1]) + '<span class="n">' + counts[t[0]] + '</span></button>';
  }).join("");
  TABS.forEach(function (t) { document.getElementById("panel-" + t[0]).style.display = t[0] === tab ? "block" : "none"; });
}

function dotFor(site, s) {
  if (s.loginOpen[site]) return "amber";
  if (!s.connected[site] || s.session[site] === "bad") return "red";
  return "green";
}

function renderStatus(s) {
  var names = { humble: "Humble", steam: "Steam" }, bad = [];
  ["humble", "steam"].forEach(function (site) {
    var d = dotFor(site, s);
    document.getElementById("dot-" + site).className = "dot " + d;
    if (s.loginOpen[site]) bad.push(names[site] + ": the login window is still open. Log in there, then click Done logging in.");
    else if (!s.connected[site]) bad.push(names[site] + " is not connected. Click Connect and log in.");
    else if (s.session[site] === "bad") bad.push(names[site] + " rejected the saved login. Click Connect and log in again.");
  });
  ["sync", "redeem", "download"].forEach(function (k) {
    var l = s.last[k], el = document.getElementById("last-" + k);
    if (!l) { el.innerHTML = '<span class="dot"></span>Not run yet'; return; }
    el.innerHTML = '<span class="dot ' + (l.ok ? "green" : "red") + '"></span>' + (l.ok ? "OK" : "Problem") + " at " + esc(clock(l.at)) + ": " + esc(l.message);
    if (!l.ok) bad.push(STEP_NAMES[k] + " had a problem: " + l.message);
  });
  var a = document.getElementById("attention");
  a.className = "attention " + (bad.length ? "bad" : "good");
  a.innerHTML = bad.length ? "<b>Needs attention</b><ul>" + bad.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul>"
    : "<b>All good.</b> Both accounts are connected and nothing has failed.";
}

function render() {
  var s = state;
  document.getElementById("demo-badge").style.display = s.demo ? "inline-block" : "none";
  document.getElementById("reset-wrap").style.display = s.demo ? "inline" : "none";
  setAccount("humble", s);
  setAccount("steam", s);
  renderStatus(s);

  if (s.busy && !document.body.classList.contains("working")) showBusy(true, s.busy.label, Date.parse(s.busy.since));
  clearTimeout(pollTimer);
  if (s.busy) pollTimer = setTimeout(load, 2000);
  else if (document.body.classList.contains("working") && !busyActive) showBusy(false);

  var c = s.counts;
  var stats = [["Games", c.items], ["With Steam key", c.withKey], ["Keys fetched", c.keysFetched], ["Redeemed", c.redeemed], ["Waiting for redemption", c.waiting], ["With files", c.withFiles], ["Downloaded", c.downloaded]];
  document.getElementById("stats").innerHTML = stats.map(function (x) {
    return '<div class="stat"><b>' + x[1] + '</b><span>' + esc(x[0]) + '</span></div>';
  }).join("");

  renderTabs();
  renderItems();

  paged("redeemed", s.redeemed.map(function (k) {
    return "<tr><td>" + esc(k.bundle) + "</td><td>" + esc(k.title) + '</td><td class="mono">' + esc(k.key) + "</td></tr>";
  }), 3, "No keys redeemed yet.");

  paged("unredeemed", s.unredeemed.map(function (k) {
    return "<tr><td>" + esc(k.title) + '</td><td class="mono">' + esc(k.masked) + "</td><td>" + badge(k.state, label(k.state)) + "</td></tr>";
  }), 3, "No Steam keys fetched yet. Humble keeps keys hidden until revealed, and this app cannot fetch them yet.");

  paged("activity", s.activity.map(function (e) {
    var detail = [e.batch_id, e.message, e.path].filter(Boolean).join(" · ");
    return "<tr><td class='muted'>" + esc((e.timestamp || "").replace("T", " ").slice(0, 19)) + "</td><td>" + esc(e.event_type) + "</td><td>" + esc(e.title) + "</td><td>" + badge(e.result === "success" ? "success" : e.result === "invalid" ? "invalid" : "off", e.result || "") + "</td><td class='muted'>" + esc(detail) + "</td></tr>";
  }), 5, "No activity yet.");
}

var busyActive = false;

function setAccount(site, s) {
  var el = document.getElementById("status-" + site);
  var name = site === "humble" ? "Humble" : "Steam";
  if (s.loginOpen[site]) el.textContent = "Login window is open. Log in there, then click Done.";
  else if (!s.connected[site]) el.textContent = "Not connected yet. Click Connect to log in to " + name + ".";
  else if (s.session[site] === "bad") el.textContent = "Connected, but " + name + " rejected the saved login. Connect again.";
  else el.textContent = "Connected.";
}

function renderItems() {
  if (!state) return;
  var q = (document.getElementById("filter").value || "").toLowerCase();
  var rows = state.items.filter(function (i) {
    return !q || (i.title + " " + i.bundle + " " + i.publisher).toLowerCase().indexOf(q) !== -1;
  });
  document.getElementById("item-count").textContent = rows.length + " of " + state.items.length;
  paged("library", rows.map(function (i) {
    var keyCell = i.hasKey ? badge(i.keyState, label(i.keyState)) : '<span class="muted">—</span>';
    var fileCell = i.downloaded ? badge("done", "Downloaded")
      : i.downloadable ? badge(i.offered ? "pending" : "off", i.offered ? "Ready" : "Not offered")
      : i.hasFile ? badge("unrevealed", "Not fetched yet")
      : '<span class="muted">—</span>';
    var action = i.downloadable && !i.downloaded ? '<button onclick="downloadItem(&quot;' + esc(i.id) + '&quot;)">Download</button>' : "";
    return "<tr><td>" + esc(i.title) + "</td><td class='muted'>" + esc(i.bundle) + "</td><td>" + esc(i.itemType) + (i.fileType ? ' <span class="muted">(' + esc(i.fileType) + ')</span>' : "") + "</td><td>" + keyCell + "</td><td>" + fileCell + "</td><td>" + action + "</td></tr>";
  }), 6, state.items.length ? "No matches." : "Nothing here yet. Run Sync library.");
}

load();
</script>
</body>
</html>`;
}
