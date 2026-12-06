(() => {
  "use strict";

  const STORAGE_KEY = "barcode-receiver:scans";
  const SETTINGS_KEY = "barcode-receiver:settings";

  const $ = (id) => document.getElementById(id);
  const input = $("manualInput");
  const rowsEl = $("rows");
  const countEl = $("count");
  const statusEl = $("status");

  let scans = load(STORAGE_KEY, []);
  let settings = load(SETTINGS_KEY, { allowDup: false, beepOn: true, apiUrl: "" });
  let html5Qr = null;
  let lastCamCode = "", lastCamTime = 0;

  // ---------- storage ----------
  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scans));
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch { /* storage unavailable */ }
  }

  // ---------- core: receive a barcode ----------
  function receive(code, source) {
    code = String(code || "").trim();
    if (!code) return;

    if (!settings.allowDup && scans.some((s) => s.code === code)) {
      setStatus(`Duplicate ignored: ${code}`, true);
      return;
    }

    const scan = { code, source, time: new Date().toISOString() };
    scans.unshift(scan);
    save();
    render(true);
    setStatus(`Received: ${code}`);
    if (settings.beepOn) beep();
    sendToApi(scan);
  }

  // ---------- UI ----------
  function render(flashFirst = false) {
    rowsEl.innerHTML = "";
    scans.forEach((s, i) => {
      const tr = document.createElement("tr");
      if (flashFirst && i === 0) tr.className = "flash";

      const n = document.createElement("td"); n.textContent = scans.length - i;
      const c = document.createElement("td"); c.className = "code"; c.textContent = s.code;
      const src = document.createElement("td"); src.textContent = s.source;
      const t = document.createElement("td"); t.textContent = new Date(s.time).toLocaleString();
      const d = document.createElement("td");
      const btn = document.createElement("button");
      btn.textContent = "Delete";
      btn.onclick = () => { scans.splice(i, 1); save(); render(); };
      d.appendChild(btn);

      tr.append(n, c, src, t, d);
      rowsEl.appendChild(tr);
    });
    countEl.textContent = scans.length;
  }

  function setStatus(msg, warn = false) {
    statusEl.textContent = msg;
    statusEl.style.background = warn ? "#d97706" : "";
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      osc.frequency.value = 880;
      osc.connect(ctx.destination);
      osc.start();
      setTimeout(() => { osc.stop(); ctx.close(); }, 120);
    } catch { /* audio blocked */ }
  }

  // ---------- optional API ----------
  async function sendToApi(scan) {
    if (!settings.apiUrl) return;
    try {
      await fetch(settings.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scan),
      });
    } catch (e) {
      setStatus("API send failed (check URL / CORS)", true);
    }
  }

  // ---------- 1. Scanner (keyboard wedge) + manual ----------
  // USB/Bluetooth scanners type the code very fast and finish with Enter.
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const value = input.value;
      input.value = "";
      receive(value, "scanner/manual");
    }
  });

  // Keep the field focused so scans are always captured.
  document.addEventListener("click", (e) => {
    const tag = e.target.tagName;
    if (!["INPUT", "BUTTON", "LABEL", "A"].includes(tag)) input.focus();
  });
  window.addEventListener("focus", () => input.focus());

  // ---------- 2. Camera ----------
  $("startCam").onclick = async () => {
    if (!window.Html5Qrcode) { setStatus("Camera library failed to load", true); return; }
    html5Qr = new Html5Qrcode("reader");
    try {
      await html5Qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 280, height: 160 } },
        (text) => {
          const now = Date.now();
          if (text === lastCamCode && now - lastCamTime < 2000) return; // debounce
          lastCamCode = text; lastCamTime = now;
          receive(text, "camera");
        }
      );
      $("startCam").disabled = true;
      $("stopCam").disabled = false;
      setStatus("Camera scanning...");
    } catch (err) {
      setStatus("Camera error: " + (err?.message || err), true);
    }
  };

  $("stopCam").onclick = async () => {
    if (html5Qr) {
      try { await html5Qr.stop(); html5Qr.clear(); } catch {}
      html5Qr = null;
    }
    $("startCam").disabled = false;
    $("stopCam").disabled = true;
    setStatus("Ready for scanner");
    input.focus();
  };

  // ---------- 3. Table controls ----------
  $("allowDup").checked = settings.allowDup;
  $("beepOn").checked = settings.beepOn;
  $("apiUrl").value = settings.apiUrl;

  $("allowDup").onchange = (e) => { settings.allowDup = e.target.checked; save(); };
  $("beepOn").onchange = (e) => { settings.beepOn = e.target.checked; save(); };
  $("apiUrl").onchange = (e) => { settings.apiUrl = e.target.value.trim(); save(); };

  $("clearAll").onclick = () => {
    if (!scans.length) return;
    if (confirm("Delete all scanned barcodes?")) { scans = []; save(); render(); }
  };

  $("exportCsv").onclick = () => {
    if (!scans.length) { setStatus("Nothing to export", true); return; }
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = ["barcode,source,time"].concat(
      scans.slice().reverse().map((s) => [s.code, s.source, s.time].map(esc).join(","))
    );
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `barcodes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  render();
  input.focus();
})();
