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
</style>
</head>
<body>
<header>
  <h1>Humble Sort</h1>
  <span class="sub">Catalog your library, redeem Steam keys, download your files.</span>
  <span id="demo-badge" class="demo" style="display:none">DEMO: fake data</span>
</header>
<main>
  <h2>Accounts</h2>
  <div class="grid">
    <div class="card" id="acct-humble">
      <h3>Humble Bundle</h3>
      <p id="status-humble">Checking…</p>
      <div class="row">
        <button onclick="act('/api/connect/humble')">Connect</button>
        <button onclick="act('/api/finish/humble')">Done logging in</button>
      </div>
    </div>
    <div class="card" id="acct-steam">
      <h3>Steam</h3>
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
      <p>Reads every order and item from Humble into this app. Safe to run again.</p>
      <button class="primary" onclick="act('/api/sync')">Sync library</button>
    </div>
    <div class="card">
      <div class="step">Step 2</div>
      <h3>Redeem Steam keys</h3>
      <p>Adds up to 15 keys to Steam. If Steam asks you to wait, the rest stay pending.</p>
      <label class="check"><input type="checkbox" id="confirm-batch" onchange="syncConfirm()"> I'm ready to redeem the next batch</label>
      <button id="redeem-btn" class="primary" disabled onclick="redeem()">Redeem next batch</button>
    </div>
    <div class="card">
      <div class="step">Step 3</div>
      <h3>Download files</h3>
      <p>Downloads books, comics, audio, and video into your Downloads folder, sorted by type.</p>
      <button class="primary" onclick="act('/api/download-all')">Download all</button>
    </div>
  </div>

  <div class="stats" id="stats"></div>

  <h2>Library</h2>
  <div class="toolbar">
    <input type="search" id="filter" placeholder="Search title or publisher" oninput="renderItems()">
    <span class="muted" id="item-count"></span>
  </div>
  <table>
    <thead><tr><th>Title</th><th>Bundle</th><th>Type</th><th>Steam key</th><th>File</th><th></th></tr></thead>
    <tbody id="items"></tbody>
  </table>

  <h2>Redeemed keys</h2>
  <p class="muted" style="margin:0 0 10px">Keys already redeemed on Steam, grouped by the bundle they came from.</p>
  <table>
    <thead><tr><th>Bundle</th><th>Title</th><th>Key</th></tr></thead>
    <tbody id="redeemed"></tbody>
  </table>

  <h2>Steam keys not yet redeemed</h2>
  <p class="muted" style="margin:0 0 10px">Duplicates show as separate rows so you can share them. Keys are masked here; only the last 4 characters show.</p>
  <table>
    <thead><tr><th>Title</th><th>Key</th><th>Status</th></tr></thead>
    <tbody id="unredeemed"></tbody>
  </table>

  <h2>Activity</h2>
  <table>
    <thead><tr><th>When</th><th>Event</th><th>Title</th><th>Result</th><th>Detail</th></tr></thead>
    <tbody id="activity"></tbody>
  </table>

  <footer>
    <a href="/audit-log.csv">Download full audit log (CSV)</a>
    <span id="reset-wrap" style="display:none"><button onclick="resetDemo()">Reset demo data</button></span>
  </footer>
</main>
<div class="toast" id="toast"></div>

<script>
var state = null;

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function badge(kind, label) { return '<span class="badge ' + esc(kind) + '">' + esc(label) + '</span>'; }
function label(s) { return { redeemed: "Redeemed", pending: "Pending", failed: "Failed", none: "No key", off: "Not offered", success: "Success", invalid: "Rejected" }[s] || s; }

function toast(msg) {
  var t = document.getElementById("toast");
  t.textContent = msg; t.style.display = "block";
  clearTimeout(toast._t); toast._t = setTimeout(function () { t.style.display = "none"; }, 4500);
}

function syncConfirm() {
  document.getElementById("redeem-btn").disabled = !document.getElementById("confirm-batch").checked;
}

async function api(method, url) {
  var r = await fetch(url, { method: method });
  return r.json();
}

async function load() {
  state = await api("GET", "/api/state");
  render();
}

async function act(url) {
  var res = await api("POST", url);
  toast(res.message || (res.ok ? "Done." : "Something went wrong."));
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

function render() {
  var s = state;
  document.getElementById("demo-badge").style.display = s.demo ? "inline-block" : "none";
  document.getElementById("reset-wrap").style.display = s.demo ? "inline" : "none";
  setAccount("humble", s);
  setAccount("steam", s);

  var c = s.counts;
  var stats = [["Titles", c.items], ["With Steam key", c.withKey], ["Redeemed", c.redeemed], ["Waiting for redemption", c.waiting], ["Downloadable", c.offered], ["Downloaded", c.downloaded]];
  document.getElementById("stats").innerHTML = stats.map(function (x) {
    return '<div class="stat"><b>' + x[1] + '</b><span>' + esc(x[0]) + '</span></div>';
  }).join("");

  renderItems();

  var r = s.redeemed;
  document.getElementById("redeemed").innerHTML = r.length ? r.map(function (k) {
    return "<tr><td>" + esc(k.bundle) + "</td><td>" + esc(k.title) + '</td><td class="mono">' + esc(k.key) + "</td></tr>";
  }).join("") : '<tr><td class="empty" colspan="3">No keys redeemed yet.</td></tr>';

  var u = s.unredeemed;
  document.getElementById("unredeemed").innerHTML = u.length ? u.map(function (k) {
    return "<tr><td>" + esc(k.title) + '</td><td class="mono">' + esc(k.masked) + "</td><td>" + badge(k.state, label(k.state)) + "</td></tr>";
  }).join("") : '<tr><td class="empty" colspan="3">No unredeemed keys. Run Sync library first.</td></tr>';

  var a = s.activity;
  document.getElementById("activity").innerHTML = a.length ? a.map(function (e) {
    var detail = [e.batch_id, e.message, e.path].filter(Boolean).join(" · ");
    return "<tr><td class='muted'>" + esc((e.timestamp || "").replace("T", " ").slice(0, 19)) + "</td><td>" + esc(e.event_type) + "</td><td>" + esc(e.title) + "</td><td>" + badge(e.result === "success" ? "success" : e.result === "invalid" ? "invalid" : "off", e.result || "") + "</td><td class='muted'>" + esc(detail) + "</td></tr>";
  }).join("") : '<tr><td class="empty" colspan="5">No activity yet.</td></tr>';
}

function setAccount(site, s) {
  var el = document.getElementById("status-" + site);
  var name = site === "humble" ? "Humble" : "Steam";
  if (s.loginOpen[site]) el.textContent = "Login window is open. Log in there, then click Done.";
  else if (s.connected[site]) el.textContent = "Connected.";
  else el.textContent = "Not connected yet. Click Connect to log in to " + name + ".";
}

function renderItems() {
  if (!state) return;
  var q = (document.getElementById("filter").value || "").toLowerCase();
  var rows = state.items.filter(function (i) {
    return !q || (i.title + " " + i.publisher).toLowerCase().indexOf(q) !== -1;
  });
  document.getElementById("item-count").textContent = rows.length + " of " + state.items.length;
  document.getElementById("items").innerHTML = rows.length ? rows.map(function (i) {
    var keyCell = i.hasKey ? badge(i.keyState, label(i.keyState)) : badge("none", "No key");
    var fileCell = !i.downloadable ? '<span class="muted">Not downloadable</span>' : i.downloaded ? badge("done", "Downloaded") : badge(i.offered ? "pending" : "off", i.offered ? "Ready" : "Not offered");
    var action = i.downloadable && !i.downloaded ? '<button onclick="downloadItem(&quot;' + esc(i.id) + '&quot;)">Download</button>' : "";
    return "<tr><td>" + esc(i.title) + "</td><td>" + esc(i.bundle) + "</td><td class='muted'>" + esc(i.publisher) + "</td><td>" + esc(i.itemType) + (i.fileType ? ' <span class="muted">(' + esc(i.fileType) + ')</span>' : "") + "</td><td>" + keyCell + "</td><td>" + fileCell + "</td><td>" + action + "</td></tr>";
  }).join("") : '<tr><td class="empty" colspan="7">' + (state.items.length ? "No matches." : "Nothing here yet. Run Sync library.") + "</td></tr>";
}

load();
</script>
</body>
</html>`;
}
