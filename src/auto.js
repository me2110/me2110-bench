// Automated steps: the runner talks to the robot's Teensy, prompts each action, checks what the
// bench firmware (or the library's telemetry) reports, fills in record fields and ticks pass lines.
// The tester still marks Pass, Fail or Skip. Routines are named by protocol tests in auto.r.
const Auto = (() => {
  let sim = null, link = null, useSim = !!store.get("bench:sim");
  const st = { status: "idle", detail: "", msgs: [], seq: 0, lines: [], waiters: [] };
  let run = null;   // the routine in progress

  // ---------- messages
  const num = x => x === undefined || x === "-" ? null : +x;
  function parse(l) {
    if (l[0] === RS) {
      const k = l[1], body = l.slice(2).trim();
      if (k === "H") return { k: "tH", raw: l };
      if (k === "#") { const kv = {}; body.replace(/(\w+)=(\S+)/g, (_, a, b) => { kv[a] = b; }); return { k: "t#", kv, raw: l }; }
      const parts = body.split(" "), t = +parts[0], kv = {};
      parts.slice(1).forEach(p => { const i = p.indexOf("="); if (i > 0) kv[p.slice(0, i)] = p.slice(i + 1); });
      if (k === "S") return { k: "tS", t, kv, a: +kv.a || 0, d: +kv.d || 0, tr: +kv.tr, g: +kv.g, w: kv.w, raw: l };
      if (k === "E") { const [key, val] = Object.entries(kv)[0] || []; return { k: "tE", t, key, val, raw: l }; }
      return { k: "t?", raw: l };
    }
    if (/^me2110:/.test(l)) return { k: "lib", text: l };
    const p = l.trim().split(/\s+/), k = p[0];
    switch (k) {
      case "E": case "W": return { k, t: +p[1], n: +p[2], v: +p[3] };
      case "T": return { k, t: +p[1], v: +p[2] };
      case "O": return { k, t: +p[1], m1: p[2], m2: p[3], l1: +p[4], l2: +p[5], d: (p[6] || "0000").split("").map(Number) };
      case "S": return { k, t: +p[1], pot: +p[2], enc: +p[3] };
      case "U": case "L": return { k, t: +p[1], v: +p[2], us: +p[3] };
      case "G": return { k, t: +p[1], us: +p[2], usMiss: +p[3], li: +p[4], liMiss: +p[5] };
      case "I": return { k, t: +p[1], ticks: +p[2], flips: +p[3], switches: +p[4], calls: +p[5] };
      case "C": return { k, p: +p[1], e: +p[2], s: +p[3] || 0 };   // s: second read, TWICE mode
      case "N": return { k, c: +p[1], d: +p[2] };
      case "P": return { k, n: +p[1] };
      case "TM": return { k, n: +p[1] };
      case "R": return { k, n: +p[1], v: +p[2] };
      default: return { k: k === "OK" ? "OK" : k === "READY" || k === "WD" || k === "ERR" || k === "HELLO" ? k : "text", text: l, arg: p.slice(1).join(" ") };
    }
  }
  function onLine(l) {
    const m = parse(l); m.seq = ++st.seq; m.at = Date.now();
    st.msgs.push(m); if (st.msgs.length > 6000) st.msgs.splice(0, 3000);
    if (m.k !== "tS" && m.k !== "P" && m.k !== "S" && m.k !== "U" && m.k !== "L" && m.k !== "O" && m.k !== "G" && m.k !== "HELLO") { st.lines.push(l.replace(RS, "␞")); if (st.lines.length > 60) st.lines.shift(); }
    for (const w of st.waiters.slice()) if (w.pred(m)) { st.waiters.splice(st.waiters.indexOf(w), 1); clearTimeout(w.timer); w.resolve(m); }
    if (run) run.tickLive();
    if (m.k === "HELLO" || m.k === "tH") renderBar();
  }
  function onStatus(s, detail) { st.status = s; st.detail = detail || ""; for (const w of st.waiters.slice()) if (w.onStatus) w.onStatus(s); renderBar(); }

  function makeLink() {
    if (link) { try { link.disconnect(); } catch (_) {} }
    if (useSim) { if (!sim) sim = new Sim(); window.benchSim = sim; link = Link.sim({ status: onStatus, line: onLine }, sim); }
    else link = new Link({ status: onStatus, line: onLine });
    st.status = "idle"; renderBar(); renderSim();
  }

  // ---------- connection bar
  const hello = () => { const h = link && link.hello || ""; const g = k => (h.match(new RegExp(k + "=(\\S+)")) || [])[1]; return { lib: g("lib"), fast: g("fast"), built: (g("built") || "").replace(/_/g, " ") }; };
  function renderBar() {
    const el = $("#linkbar"); if (!el) return;
    const s = st.status, ok = s === "ready", h = hello();
    const txt = { idle: "Not connected", unsupported: "This browser cannot open USB serial ports. Use Chrome or Edge on the GitHub Pages site.", cancelled: "No port chosen.", opening: "Opening the port", waiting: "Port open, waiting for the sketch to announce itself", ready: link && link.kind === "tm" ? "Connected to a sketch with telemetry" : "Connected to the bench firmware", lost: st.detail || "Connection lost", busy: "Another program has the port. Close the Arduino Serial Monitor or the Logic Sandbox, then connect again." }[s] || s;
    const info = ok && link.kind === "bench" ? ` · me2110 ${esc(h.lib || "?")} · fast inputs ${esc(h.fast || "?")} · built ${esc(h.built || "?")}` : "";
    el.innerHTML = `<span class="ldot ${ok ? "on" : s === "waiting" || s === "opening" || s === "lost" ? "wait" : ""}" aria-hidden="true"></span>
      <span class="lst"><b>${useSim ? "Simulated Teensy: " : ""}${esc(txt)}</b>${info}</span>
      <span class="lbtns">${s === "idle" || s === "cancelled" || s === "busy" || s === "unsupported" ? `<button type="button" class="btn pri" data-auto="connect">Connect Teensy</button>` : `<button type="button" class="btn" data-auto="disconnect">Disconnect</button>`}
      <label class="simtog"><input type="checkbox" id="simtog" ${useSim ? "checked" : ""}> Simulated Teensy</label></span>
      ${st.lines.length ? `<details class="llog"><summary>Serial messages</summary><pre>${esc(st.lines.slice(-30).join("\n"))}</pre></details>` : ""}`;
  }

  // ---------- simulated bench panel
  function renderSim() {
    const el = $("#simpanel"); if (!el) return;
    el.hidden = !useSim; if (!useSim) return;
    const b = sim.bench;
    el.innerHTML = `<details${store.get("bench:simclosed") ? "" : " open"} id="simdet"><summary>Simulated bench: the Teensy's inputs, sensors and SD slot</summary><div class="simg">
      <label>Sketch <select data-sim="sketch"><option value="bench"${sim.sketch === "bench" ? " selected" : ""}>Bench firmware</option><option value="timeline"${sim.sketch === "timeline" ? " selected" : ""}>Timeline sketch</option></select></label>
      <label>Fast inputs <select data-sim="fast">${["none", "0", "1"].map(v => `<option${sim.fast === v ? " selected" : ""}>${v}</option>`).join("")}</select></label>
      <button type="button" class="btn${b.track ? " pri" : ""}" data-sim="track">Track ${b.track ? "closed" : "open"}</button>
      <button type="button" class="btn" data-sim="flick">Flick track</button>
      <span class="simsw">${[4, 5, 6, 7, 8, 9].map(n => `<button type="button" class="btn${b.sw[n] ? " pri" : ""}" data-sim="sw" data-n="${n}" title="Hold to keep closed">${n}</button>`).join("")}<button type="button" class="btn" data-sim="tap">Tap 4</button></span>
      <span class="simsw"><button type="button" class="btn" data-sim="enc" data-n="-${sim.cpr}">−1 rev</button><button type="button" class="btn" data-sim="enc" data-n="-5">−5</button><button type="button" class="btn" data-sim="enc" data-n="5">+5</button><button type="button" class="btn" data-sim="enc" data-n="${sim.cpr}">+1 rev</button></span>
      <label>Pot <input type="range" min="0" max="1023" value="${b.pot}" data-sim="pot"></label>
      <label>Ultrasonic cm <input type="range" min="2" max="450" value="${b.us ?? 450}" data-sim="us"></label>
      <label><input type="checkbox" data-sim="usPlug" ${b.usPlug ? "checked" : ""}> Ultrasonic plugged in</label>
      <label>LIDAR mm <input type="range" min="30" max="1300" value="${b.lidar ?? 1300}" data-sim="lidar"></label>
      <label><input type="checkbox" data-sim="lidarPlug" ${b.lidarPlug ? "checked" : ""}> LIDAR plugged in</label>
      <label>SD card <select data-sim="card">${[["none", "Empty slot"], ["fat", "FAT32 card"], ["exfat", "exFAT card"]].map(([v, l]) => `<option value="${v}"${b.card === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <button type="button" class="btn" data-sim="pull">Pull card</button>
      <button type="button" class="btn" data-sim="pulses">Pulse generator, 200</button>
      <button type="button" class="btn" data-sim="power">Power cycle</button></div></details>`;
  }
  function simAct(el, ev) {
    const a = el.dataset.sim, b = sim.bench;
    if (ev === "change" || ev === "input") {
      if (a === "sketch") { sim.sketch = el.value; sim.power(false); setTimeout(() => sim.power(true), 300); }
      else if (a === "fast") sim.fast = el.value;
      else if (a === "pot") b.pot = +el.value;
      else if (a === "us") b.us = +el.value > 440 ? null : +el.value;
      else if (a === "lidar") b.lidar = +el.value > 1250 ? null : +el.value;
      else if (a === "usPlug" || a === "lidarPlug") b[a] = el.checked;
      else if (a === "card") b.card = el.value;
      return;
    }
    if (a === "track") { b.track = b.track ? 0 : 1; renderSim(); }
    else if (a === "flick") { const v = b.track; b.track = v ? 0 : 1; setTimeout(() => { b.track = v; }, 120); setTimeout(() => { b.track = v ? 0 : 1; }, 260); setTimeout(() => { b.track = v; }, 380); }
    else if (a === "tap") sim.press(4, 40);
    else if (a === "enc") sim.turn(+el.dataset.n);
    else if (a === "pull") { sim.pullCard(); renderSim(); }
    else if (a === "pulses") sim.pulses(200, 10, 60);
    else if (a === "power") { sim.power(false); setTimeout(() => sim.power(true), 600); }
  }

  // ---------- the routine context
  class Stop extends Error {}
  class Ctx {
    constructor(t, r) { this.t = t; this.r = r; this.subs = {}; this.prompt = null; this.live = null; this.buttons = []; this.cancelled = false; this.fast = hello().fast; }
    log(s) { (this.r.log = this.r.log || []).push(s); save(); renderLog(this.t); }
    sub(i, ok, text) { if (this.cmp) { this.log("· " + text); return ok; } if (i == null) { this.log((ok ? "✓ " : "✗ ") + text); return ok; } this.subs[i] = (this.subs[i] ?? true) && !!ok; this.log((ok ? "✓ " : "✗ ") + text); return ok; }
    rec(k, v) {
      const f = (this.t.rec || []).find(x => x.k === k); if (!f) return;
      if (this.cmp && !this.cmpKeys.has(k)) { this.log(`v1.2.0 build, ${f.l}: ${v}${f.u ? " " + f.u : ""} (not recorded)`); return; }
      this.r.v[k] = String(v); save();
      const inp = document.querySelector(`[data-v="${CSS.escape(k)}"]`);
      if (inp) { inp.value = String(v); inp.dispatchEvent(new Event("input", { bubbles: true })); }
      this.log(`Recorded ${f.l}: ${v}${f.u ? " " + f.u : ""}`);
    }
    inLimit(k) { const f = (this.t.rec || []).find(x => x.k === k); return f ? check(f, this.r.v[k]) !== "out" : true; }
    check() { if (this.cancelled) throw new Stop(); }
    mark() { return st.seq; }
    since(m, k) { return st.msgs.filter(x => x.seq > m && (!k || x.k === k)); }
    last(k, pred) { for (let i = st.msgs.length - 1; i >= 0; i--) { const m = st.msgs[i]; if (m.k === k && (!pred || pred(m))) return m; } return null; }
    next(pred, ms, since) {
      this.check();
      if (since != null) { const hit = st.msgs.find(x => x.seq > since && pred(x)); if (hit) return Promise.resolve(hit); }
      return new Promise(res => { const w = { pred, resolve: res, timer: ms ? setTimeout(() => { st.waiters.splice(st.waiters.indexOf(w), 1); res(null); }, ms) : 0 }; st.waiters.push(w); this.waiter = w; });
    }
    wait(ms) { this.check(); return new Promise(res => { this.sleep = setTimeout(res, ms); }).then(() => this.check()); }
    send(c) { this.check(); return link.send(c); }
    async ok(cmd, word) { const m = this.mark(); this.send(cmd); const r = await this.next(x => x.k === "OK" && x.arg.startsWith(word || cmd.split(" ")[0]), 2000, m); if (!r) throw new Error("No answer to " + cmd + ". Is the bench firmware running?"); return r; }
    async mode(name) { const m = this.mark(); this.send("MODE " + name); if (!await this.next(x => x.k === "OK" && x.arg === "MODE " + name, 2000, m)) throw new Error("The bench firmware did not switch to " + name + "."); return m; }
    out() { return this.last("O") || { m1: "?", m2: "?", l1: 0, l2: 0, d: [0, 0, 0, 0] }; }
    track() { const m = this.last("T"); return m ? m.v : null; }
    // Show a prompt. Resolves with { msg } when until() matches a new message, or { btn } on a button.
    step(text, o = {}) {
      this.check();
      this.prompt = text; this.live = o.live || null; this.buttons = o.buttons || [];
      renderCard();
      return new Promise(res => {
        const done = v => { this.prompt = null; this.live = null; this.buttons = []; if (w) { st.waiters.splice(st.waiters.indexOf(w), 1); clearTimeout(w.timer); } this.pick = null; renderCard(); res(v); };
        this.pick = btn => done({ btn });
        this.cancelPrompt = () => done({ cancelled: true });
        let w = null;
        if (o.until) {
          const since = this.mark();
          const hit = st.msgs.find(x => x.seq > since && o.until(x));
          if (hit) return done({ msg: hit });
          w = { pred: o.until, resolve: m => done({ msg: m }), timer: o.timeout ? setTimeout(() => done({ timeout: true }), o.timeout) : 0 };
          st.waiters.push(w);
        }
      }).then(v => { this.check(); return v; });
    }
    async ask(q) { const r = await this.step(q, { buttons: ["Yes", "No"] }); return r.btn === "Yes"; }
    async collect(k, ms, live) { const m = this.mark(); this.live = live || null; if (live) { this.prompt = this.prompt || "Measuring"; renderCard(); } await this.wait(ms); this.live = null; return this.since(m, k); }
    // Restart the Teensy, wait for the bench firmware to announce itself, START it, and return the
    // library's own messages from the first library call (the SD card check).
    async restart() {
      this.log("Restarting the Teensy");
      this.send("RESTART");
      const until = Date.now() + 12000;
      await this.wait(400);
      while (Date.now() < until && !(st.status === "ready" && link.kind === "bench" && !link.started && link.hello)) { await this.wait(100); if (st.status === "lost" && useSim === false) this.prompt = "Waiting for the Teensy to come back. If it does not reconnect, press Connect Teensy."; }
      this.prompt = null;
      if (!(st.status === "ready" && link.kind === "bench")) throw new Error("The Teensy did not come back after the restart.");
      return this.start();
    }
    async start() {
      const m = this.mark();
      this.send("START");
      const r = await this.next(x => x.k === "READY", 5000, m);
      if (!r) throw new Error("The bench firmware did not answer START.");
      link.started = true; this.fast = hello().fast;
      const lib = this.since(m, "lib").map(x => x.text);
      lib.forEach(x => this.log("Teensy: " + x));
      return lib;
    }
    async read(pin) { const m = this.mark(); this.send("R"); const r = await this.next(x => x.k === "R", 2000, m); return r ? r.v : null; }
    async tm() {
      if (link.kind === "bench") { if (!link.started) await this.start(); await this.ok("TEL 1"); }
      const m = this.mark(); link.askTelemetry(50);
      const s = await this.next(x => x.k === "tS", 4000, m);
      if (!s) throw new Error("No telemetry frames. The sketch needs robot.telemetry(true).");
      return s;
    }
    tickLive() { if (this.live || this.prompt) renderCard(true); }
  }

  // ---------- routines
  const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const NAMES = { 1: "the track switch (input 1)", 4: "switch 4", 5: "switch 5", 6: "switch 6", 7: "switch 7", 8: "switch 8", 9: "switch 9" };
  const R = {
  inputs: { needs: "bench", run: async c => {
    await c.restart(); await c.mode("IN");
    for (const n of [1, 4, 5, 6, 7, 8, 9]) {
      const m0 = c.mark();
      const a = await c.step(`Close ${NAMES[n]} and hold it closed.`, { until: m => m.k === "E" && m.n === n && m.v === 1, buttons: ["Skip this input"] });
      if (!a.msg) { c.sub(0, false, `Input ${n} skipped`); continue; }
      const b = await c.step(`Release ${NAMES[n]}.`, { until: m => m.k === "E" && m.n === n && m.v === 0, buttons: ["Skip"] });
      const stray = c.since(m0, "E").filter(m => m.n !== n && m.n > 3 && m.v === 1);
      c.sub(0, !!b.msg && !stray.length, `Input ${n} reads 1 only while closed${stray.length ? `, but input ${stray[0].n} also read 1` : ""}`);
    }
    const m1 = c.mark(), enc = () => c.since(m1, "E").filter(m => m.n === 2 || m.n === 3);
    await c.step("Turn the encoder shaft slowly through a few steps.", { until: () => enc().filter(m => m.n === 2).length >= 4 && enc().filter(m => m.n === 3).length >= 4, buttons: ["Done"], live: () => `Line A changes ${enc().filter(m => m.n === 2).length}, line B changes ${enc().filter(m => m.n === 3).length}` });
    const ev = enc(); let alt = 0; for (let i = 1; i < ev.length; i++) if (ev[i].n !== ev[i - 1].n) alt++;
    c.sub(1, ev.length >= 6 && alt >= (ev.length - 1) * 0.75, `Inputs 2 and 3 changed ${ev.length} times, alternating ${alt} of ${Math.max(0, ev.length - 1)}`);
    let lo = 9999, hi = -1; const m2 = c.mark(), upd = () => { for (const m of c.since(m2, "S")) { lo = Math.min(lo, m.pot); hi = Math.max(hi, m.pot); } };
    await c.step("Sweep the pot slowly from one end to the other and back.", { until: () => { upd(); return lo <= 20 && hi >= 1000; }, buttons: ["Done"], live: () => { upd(); return `Pot low ${lo === 9999 ? "-" : lo}, high ${hi < 0 ? "-" : hi}`; } });
    upd(); c.rec("pmin", lo); c.rec("pmax", hi);
    c.sub(2, lo < 50 && hi > 970, `Pot runs ${lo} to ${hi}`);
  } },
  outputs: { needs: "bench", run: async c => {
    await c.mode("OUT");
    const S = [["M 1 1 200", "M 1 1 0", o => o.m1 === "F", "l1", 1, "Motor 1 turns forward and its LED (D23) is solid"], ["M 1 2 200", "M 1 1 0", o => o.m1 === "R", "l1", 2, "Motor 1 turns in reverse and its LED blinks"],
      ["M 2 1 200", "M 2 1 0", o => o.m2 === "F", "l2", 1, "Motor 2 turns forward and its LED (D22) is solid"], ["M 2 2 200", "M 2 1 0", o => o.m2 === "R", "l2", 2, "Motor 2 turns in reverse and its LED blinks"],
      ...[1, 2, 3, 4].map(n => [`D ${n} 1`, `D ${n} 0`, o => o.d[n - 1] === 1, null, 0, `The load on DO${n} turns on`])];
    for (const [on, off, want, led, kind, q] of S) {
      const m = c.mark(); c.send(on); await c.wait(1000);
      const o = c.out(), pins = want(o);
      if (led) { const tog = c.since(m, "O").map(x => x[led]); let flips = 0; for (let i = 1; i < tog.length; i++) if (tog[i] !== tog[i - 1]) flips++;
        c.sub(1, kind === 1 ? o[led] === 1 && flips <= 1 : flips >= 6, kind === 1 ? `${led === "l1" ? "D23" : "D22"} solid in forward` : `${led === "l1" ? "D23" : "D22"} blinked ${flips} times in 1 s in reverse`); }
      const yes = await c.ask(q + "?");
      c.sub(0, pins && yes, `${on}: pins ${pins ? "match" : "do not match"}, bench ${yes ? "confirmed" : "not confirmed"}`);
      c.send(off); await c.wait(300);
    }
  } },
  args: { needs: "bench", run: async c => {
    await c.mode("OUT"); await c.wait(300);
    const key = o => [o.m1, o.m2, o.l1, o.l2, o.d.join("")].join(" ");
    const same = async (cmd, label) => { const before = key(c.out()), m = c.mark(); c.send(cmd); await c.wait(500); const ch = c.since(m, "O").some(o => key(o) !== before); c.sub(0, !ch, `${cmd} (${label}): ${ch ? "outputs changed" : "no effect"}`); };
    await same("M 3 1 200", "motor 3"); await same("M 0 1 200", "motor 0"); await same("D 5 1", "MOSFET 5"); await same("D 0 1", "MOSFET 0");
    c.send("M 1 1 200"); await c.wait(400); c.send("M 1 0 200"); await c.wait(400); c.sub(0, c.out().m1 === "0", "dir 0 stops Motor 1");
    c.send("M 1 1 200"); await c.wait(300); c.send("M 1 3 200"); await c.wait(400); c.sub(0, c.out().m1 === "0", "dir 3 stops Motor 1");
    c.send("M 1 1 255"); await c.wait(1200); c.send("M 1 1 300"); await c.wait(1200);
    c.sub(0, c.out().m1 === "F" && await c.ask("Motor 1 ran at 255, then at speed 300. Did the speed stay the same?"), "speed 300 runs like 255");
    c.send("M 1 1 -40"); await c.wait(400); c.sub(0, c.out().m1 === "0", "speed -40 clamps to 0");
    c.send("M 1 1 0");
  } },
  gate: { needs: "bench", run: async (c, p) => {
    await c.mode("GATE");
    if (p.deb) await c.ok("DEB " + p.deb);
    const on = o => o.m1 === "F" && o.d[0] === 1, off = o => o.m1 === "0" && o.d[0] === 0;
    if (c.track() !== 0) await c.step("Open the track.", { until: m => m.k === "T" && m.v === 0, buttons: ["It is open"] });
    await c.ok("COMP 1"); c.send("M 1 1 200"); c.send("D 1 1"); await c.wait(400);
    c.sub(p.c17 ? null : 0, off(c.out()), "Track open: commanded outputs stay off (gate starts blocked)");
    const cycle = async (i, pass) => {
      const a = await c.step(`Close the track${i ? ` (${i} of ${p.closures})` : ""}.`, { until: m => m.k === "T" && m.v === 1 });
      const o = await c.next(m => m.k === "O" && on(m), 400, a.msg.seq - 1) || (on(c.out()) ? c.out() : null);
      c.sub(pass, !!o, o ? `Outputs on ${o.t - a.msg.t} ms after the track closed` : "Outputs did not turn on");
      const b = await c.step("Open the track.", { until: m => m.k === "T" && m.v === 0 });
      const f = await c.next(m => m.k === "O" && off(m), 400, b.msg.seq - 1) || (off(c.out()) ? c.out() : null);
      c.sub(pass, !!f, f ? `Outputs off ${f.t - b.msg.t} ms after the track opened` : "Outputs stayed on with the track open");
    };
    if (p.c17) {
      for (let i = 1; i <= p.closures; i++) await cycle(i, 0);
      await c.step("Hold switch 4 down, then close the track.", { until: m => m.k === "T" && m.v === 1 });
      await c.wait(400); c.sub(0, on(c.out()), "Outputs follow the track with a switch held");
      await c.step("Release switch 4 and open the track.", { until: m => m.k === "T" && m.v === 0 }); await c.wait(300);
      await c.ok("COMPLOOP 1"); c.log("Now calling competitionMode(true) on every pass");
      for (let i = 1; i <= p.closures; i++) await cycle(i, 1);
      await c.ok("COMPLOOP 0");
    } else {
      await cycle(0, 1);
      await c.step("Close the track again.", { until: m => m.k === "T" && m.v === 1 }); await c.wait(300);
      c.sub(1, on(c.out()), "Outputs back on by themselves");
      const mf = c.mark();
      await c.step("Flick the track open and closed as fast as possible a few times. Leave it closed, then press Done.", { buttons: ["Done"], live: () => `Track changes ${c.since(mf, "T").length}` });
      await c.wait(400);
      c.sub(2, on(c.out()) && c.track() === 1, `After ${c.since(mf, "T").length} track changes the outputs are ${on(c.out()) ? "on" : "off"}`);
      c.send("M 1 1 0"); c.send("D 1 0"); await c.wait(300);
      await c.step("Open the track.", { until: m => m.k === "T" && m.v === 0 });
      await c.step("Close the track.", { until: m => m.k === "T" && m.v === 1 }); await c.wait(400);
      c.sub(3, off(c.out()), "Commanded off before the dropout: outputs stay off when the track closes");
    }
    c.send("M 1 1 0"); c.send("D 1 0"); await c.ok("COMP 0");
  } },
  fallback: { needs: "bench", run: async c => {
    const diffs = [];
    await c.restart();
    const m = c.mark(); await c.mode("FALLBACK");
    const tm = c.since(m, "TM")[0]; const n = tm ? tm.n : null;
    await c.ok("DEB 15");   // the switch filter also needs the tick: with every timer taken it runs inside readButton()
    c.log(`The bench firmware holds ${n} IntervalTimers`); if (n !== 4) diffs.push(`only ${n} timers free for the sketch`);
    if (c.track() !== 0) await c.step("Open the track.", { until: x => x.k === "T" && x.v === 0 });
    await c.ok("COMP 1"); c.send("M 1 1 200"); c.send("D 1 1");
    const on = o => o.m1 === "F" && o.d[0] === 1, off = o => o.m1 === "0" && o.d[0] === 0;
    await c.step("Close the track.", { until: x => x.k === "T" && x.v === 1 }); await c.wait(500);
    if (!c.sub(0, off(c.out()), "Track closed, nothing services the gate: outputs stay off")) diffs.push("outputs turned on with no gate service");
    await c.ok("PUMP 1"); await c.wait(400);
    if (!c.sub(0, on(c.out()), "moveMotor() every pass: outputs turn on")) diffs.push("outputs did not turn on under PUMP");
    await c.step("Open the track.", { until: x => x.k === "T" && x.v === 0 }); await c.wait(400);
    if (!c.sub(0, off(c.out()), "Track open: outputs turn off")) diffs.push("outputs stayed on with the track open");
    await c.ok("PUMP 0");
    await c.step("Close the track.", { until: x => x.k === "T" && x.v === 1 }); await c.wait(500);
    if (!c.sub(0, off(c.out()), "No moveMotor() calls: outputs stay off")) diffs.push("outputs turned on without PUMP");
    await c.ok("PUMP 1"); await c.wait(400);
    if (!c.sub(0, on(c.out()), "PUMP again: outputs turn on")) diffs.push("outputs did not return under PUMP");
    const ms = c.mark();
    const sw = await c.step("Press switch 4 once.", { until: x => x.k === "E" && x.n === 4 && x.v === 1, buttons: ["Skip"], timeout: 15000 });
    await c.wait(800);
    const ups = c.since(ms, "E").filter(x => x.n === 4 && x.v === 1).length;
    if (!c.sub(null, !!sw.msg && ups === 1, sw.msg ? `Switch 4 read ${ups === 1 ? "once" : ups + " times"} with the 15 ms filter running inside readButton()` : "Switch 4 not read")) diffs.push(sw.msg ? `switch 4 read ${ups} times for one press` : "switch 4 not read while the timers were taken");
    await c.ok("DEB 0");
    await c.ok("PUMP 0"); c.send("M 1 1 0"); c.send("D 1 0");
    await c.restart(); const m2 = c.mark(); await c.mode("FALLBACK"); const tm2 = c.since(m2, "TM")[0];
    c.sub(1, tm2 && tm2.n === n, `After a restart the sketch can take ${tm2 ? tm2.n : "?"} timers again`);
    await c.restart();
    c.rec("diff", diffs.length ? diffs.join("; ") : "none");
  } },
  count: { needs: "bench", run: async (c, p) => {
    for (const ph of p.phases) {
      if (c.cmp && !ph.k0) continue;
      if (ph.fast && c.fast !== ph.fast) { c.log(`Skipped "${ph.say}": needs a build with fast inputs ${ph.fast}, this one reports ${c.fast}`); continue; }
      if (ph.card) {
        await c.step(ph.card === "none" ? "Take the card out of the Teensy's slot." : `Put ${ph.card} in the Teensy's slot.`, { buttons: ["Done"] });
        const lib = await c.restart();
        const found = lib.some(l => /logging to/.test(l));
        c.sub(null, ph.card === "none" ? !found : found, ph.card === "none" ? "No card: not logging" : "Card found: " + (lib.find(l => /logging to/.test(l)) || "not logging"));
      }
      await c.mode(ph.mode || "COUNT"); await c.ok("PIN " + (ph.pin || 4)); await c.ok("DEB " + (ph.deb || 0)); await c.ok("SLOW " + (ph.slow || 0)); await c.ok("ZERO");
      let last = { p: 0, e: 0, s: 0 }, changedAt = Date.now(); const m0 = c.mark(), cur = () => { const x = c.since(m0, "C").pop(); if (x && (x.p !== last.p || x.e !== last.e || x.s !== last.s)) changedAt = Date.now(); if (x) last = x; return last; };
      // Counting a pulse train: finish once the count has stopped changing for 4 s.
      const idle = ph.auto ? setInterval(() => { cur(); if (last.p > 0 && Date.now() - changedAt > 4000 && c.pick) c.pick("Done"); }, 500) : 0;
      const r = await c.step(ph.say, { until: ph.target && ph.auto ? x => x.k === "C" && x.p >= ph.target : null, buttons: [ph.optional ? "Skip" : null, "Done"].filter(Boolean), live: () => { const x = cur(); return `Count ${x.p}${ph.k2 ? `, second read ${x.s}` : ""}${ph.raw ? `, raw edges ${x.e}` : ""}`; } });
      clearInterval(idle);
      if (r.btn === "Skip") { c.log("Skipped: " + ph.say); continue; }
      if (ph.auto && r.msg) await c.wait(1500);
      const x = cur(), k = c.fast === "0" && ph.k0 ? ph.k0 : ph.k;
      c.rec(k, x.p); if (ph.raw) c.rec(ph.raw, x.e); if (ph.k2) c.rec(ph.k2, x.s);
      if (ph.k0 && c.fast !== "1" && c.fast !== "0") c.log("This library build reports no fast inputs setting: the count reflects v1.2.0 switch reads.");
      if (ph.pass != null && !(c.fast === "0" && ph.k0)) c.sub(ph.pass, ph.eq != null ? x.p === ph.eq : ph.gt != null ? x.p > ph.gt : ph.lt != null ? x.p < ph.lt : true, `${ph.label || "Count"}: ${x.p}${ph.eq != null ? ` (target ${ph.eq})` : ""}`);
      if (ph.k2 && ph.pass2 != null) c.sub(ph.pass2, x.s === ph.eq && (ph.pass2 !== ph.pass || x.p === ph.eq), `${ph.label || "Count"}, second read: ${x.s} (target ${ph.eq})`);
    }
    await c.ok("SLOW 0"); await c.ok("DEB 0");
  } },
  resync: { needs: "bench", run: async c => {
    await c.ok("DEB 10"); await c.ok("PIN 5"); await c.mode("RESYNC");
    const raw = () => { const w = c.last("W", x => x.n === 5); return w ? w.v : 0; };
    if (raw()) await c.step("Release switch 5.", { until: x => x.k === "W" && x.n === 5 && x.v === 0 });
    await c.wait(400); let v = await c.read();
    c.sub(0, v === 0, `Switch 5 open: readButton(5) = ${v}`);
    await c.step("Press and hold switch 5.", { until: x => x.k === "W" && x.n === 5 && x.v === 1 }); await c.wait(400);
    v = await c.read(); c.sub(0, v === 1, `Held closed, first read: readButton(5) = ${v}${v === 0 ? " (stale)" : ""}`);
    await c.step("Release switch 5.", { until: x => x.k === "W" && x.n === 5 && x.v === 0 }); await c.wait(400);
    v = await c.read(); c.sub(0, v === 0, `Released: readButton(5) = ${v}`);
    await c.ok("DEB 0");
  } },
  encoder: { needs: "bench", run: async c => {
    await c.mode("ENC"); await c.ok("ZERO");
    const cnt = () => { const n = c.last("N"); return n ? n.c : 0; }, dir = () => { const n = c.last("N"); return n ? n.d : 0; };
    await c.step("Turn the shaft forward a little.", { until: x => x.k === "N" && x.c > 0, live: () => `Count ${cnt()}, dir ${dir()}` });
    c.sub(null, dir() === 1, `Forward: count rises, dir ${dir()}`);
    await c.step("Line the shaft up with your mark, then press Done.", { buttons: ["Done"], live: () => `Count ${cnt()}` }); await c.wait(300);
    const c0 = cnt();
    await c.step("Turn exactly one revolution forward, back to the mark, then press Done.", { buttons: ["Done"], live: () => `Count ${cnt()} (${cnt() - c0} from the mark)` }); await c.wait(300);
    const cpr = cnt() - c0; c.rec("cpr", cpr);
    await c.step("Turn exactly one revolution back to the mark, then press Done.", { buttons: ["Done"], live: () => `Count ${cnt()} (${cnt() - c0} from the mark)` }); await c.wait(300);
    c.sub(null, Math.abs(cnt() - c0) <= 2 && dir() === -1, `Back at the mark: ${cnt() - c0} from start, dir ${dir()}`);
    const ms = c.mark(); await c.step("Let go of the shaft.", { buttons: ["Done"] }); await c.wait(1500);
    c.sub(null, !c.since(ms, "N").some(x => x.d === 1) && dir() === -1, `Stopped: dir stays ${dir()}`);
    await c.step("Spin quickly back and forth for a few seconds, return to the mark, then press Done.", { buttons: ["Done"], live: () => `Count ${cnt()} (${cnt() - c0} from the mark)` }); await c.wait(300);
    c.sub(1, Math.abs(cnt() - c0) <= 2, `After spinning: ${cnt() - c0} counts from the mark`);
  } },
  rate: { needs: "bench", run: async c => {
    await c.mode("IN"); await c.ok("DEB 15"); await c.ok("SENS 1 1");
    const p = await c.collect("P", 5500, () => "Measuring loop rate");
    const ps = med(p.map(x => x.n)); c.rec("ps", ps);
    c.sub(0, p.length >= 4, `${p.length} rate lines in 5.5 s`);
    const u = c.last("U"), l = c.last("L");
    c.sub(1, !!u && !!l, `Ultrasonic ${u ? u.v : "none"} cm, LIDAR ${l ? l.v : "none"} mm`);
    c.sub(2, ps >= 10000, `${ps} passes/s`);
    await c.ok("SENS 0 0"); await c.ok("DEB 0");
  } },
  fresh: { needs: "bench", run: async c => {
    if (c.fast === "0") throw new Error("This test needs the default build, ME2110_FAST_INPUTS 1. With 0 every read makes its own measurement and both checks are always true.");
    await c.mode("NEW");
    const live = () => { const g = c.last("G"); return g ? `New readings per second: ultrasonic ${g.us}, LIDAR ${g.li}` : "Waiting for the first second"; };
    // counts over whole seconds; the first line after a step can straddle the change, so it is dropped
    const rates = async () => {
      const m = c.mark(), g = (await c.collect("G", 5300, live)).slice(1), n = g.length || 1, avg = k => +(g.reduce((s, x) => s + x[k], 0) / n).toFixed(1);
      return { n: g.length, us: avg("us"), usMiss: avg("usMiss"), li: avg("li"), liMiss: avg("liMiss"), ps: med(c.since(m, "P").map(x => x.n)) };
    };
    await c.step("Place one flat target 50 cm from both sensors, square to them. Press Read when it is steady.", { buttons: ["Read"], live });
    const a = await rates(); c.rec("us", a.us); c.rec("li", a.li); c.rec("ps", a.ps);
    c.sub(0, a.n >= 3 && c.inLimit("us") && c.inLimit("li"), `New readings per second: ultrasonic ${a.us}, LIDAR ${a.li}`);
    c.sub(1, a.ps >= 10000, `${a.ps} passes/s`);
    await c.step("Unplug the ultrasonic connector, then press Read.", { buttons: ["Read"] });
    const u = await rates(); c.rec("usm", u.usMiss);
    c.sub(2, c.inLimit("usm") && u.usMiss === u.us, `Ultrasonic unplugged: ${u.usMiss} misses/s, ${u.us} new readings/s`);
    await c.step("Plug the ultrasonic back in.", { buttons: ["Done"] });
    await c.step("Unplug the LIDAR connector, then press Read.", { buttons: ["Read"] });
    const l = await rates(); c.rec("lim", l.liMiss);
    c.sub(3, c.inLimit("lim") && l.liMiss === l.li, `LIDAR unplugged: ${l.liMiss} misses/s, ${l.li} new readings/s`);
    await c.step("Plug the LIDAR back in.", { buttons: ["Done"] });
    await c.wait(1500);
    const b = await rates();
    c.sub(4, b.usMiss <= 1 && b.liMiss <= 1 && b.us >= 14 && b.li >= 20, `Both plugged in: ultrasonic ${b.us}/s, LIDAR ${b.li}/s, misses ${b.usMiss} and ${b.liMiss} per second`);
  } },
  isr: { needs: "bench", run: async (c, p) => {
    const secs = p.secs || 10;
    await c.restart(); await c.mode("ISR"); await c.tm();
    await c.step(`DO1 switches on and off every 200 ms for ${secs} s. Keep clear of its load, then press Start.`, { buttons: ["Start"] });
    // where the two watched variables sit in the library's list
    const names = ((c.last("tH") || { raw: "" }).raw.match(/ w=(\S*)/) || ["", ""])[1].split(",").map(x => x.split(":")[0]);
    const kT = "w" + names.indexOf("ticks"), kF = "w" + names.indexOf("flag");
    if (kT === "w-1" || kF === "w-1") throw new Error("The telemetry hello does not list ticks and flag. Upload the bench firmware from this page.");
    const m = c.mark(); await c.ok("ISR 1");
    c.prompt = "Measuring"; c.live = () => `DO1 changes ${c.since(m, "tE").filter(x => x.key === "o1").length}`; renderCard();
    await c.wait(secs * 1000);
    c.prompt = c.live = null;
    await c.ok("ISR 0"); await c.wait(400);
    const end = c.since(m, "I")[0]; if (!end) throw new Error("The bench firmware did not report its counts.");
    // every telemetry line must match its format exactly: a line written into the middle of another does not
    const okS = /^\x1eS \d+ c=[01] g=[01] tr=[01] o=[01],[01],[01],[01] m1=\d+,-?\d+ m2=\d+,-?\d+ b=(?:-|\d+)(?:,(?:-|\d+)){8} u=\S+ l=\S+ p=\S+ e=-?\d+,-?\d+ w=\S* a=\d+ d=\d+$/;
    const okE = /^\x1eE \d+ (?:w\d+=-?[\d.]+>-?[\d.]+|m[12]=\d+,-?\d+|o[1-4]=[01]|g=[01])$/;
    const all = c.since(m), S = all.filter(x => x.k === "tS"), E = all.filter(x => x.k === "tE");
    const bad = S.filter(x => !okS.test(x.raw)).length + E.filter(x => !okE.test(x.raw)).length + all.filter(x => x.k === "t?" || x.k === "text").length;
    const drop = S.reduce((s, x) => s + x.d, 0);
    c.rec("bad", bad); c.rec("drop", drop);
    c.sub(0, !bad && !drop && S.length >= secs * 15, `${S.length} snapshots and ${E.length} events during ${end.calls} library calls from the interrupt: ${bad} broken, ${drop} dropped`);
    const o1 = E.filter(x => x.key === "o1").length;
    let pins = 0, was = 0; for (const x of c.since(m, "O")) if (x.d[0] !== was) { was = x.d[0]; pins++; }
    c.sub(1, end.switches >= secs * 4 && pins === end.switches && o1 === end.switches, `The interrupt switched DO1 ${end.switches} times: ${pins} on the pin, ${o1} in the telemetry`);
    const T = E.filter(x => x.key === kT), sent = T.length ? +T[T.length - 1].val.split(">")[1] : null;
    let gap = Infinity; for (let i = 1; i < T.length; i++) gap = Math.min(gap, T[i].t - T[i - 1].t);
    c.rec("nw", +(T.length / secs).toFixed(1));
    c.sub(2, T.length >= secs * 30 && gap >= 20 && sent === end.ticks, `Counter: ${T.length} events, at least ${gap} ms apart, last value sent ${sent}, true value ${end.ticks}`);
    const F = E.filter(x => x.key === kF).length;
    c.sub(3, end.flips > 0 && F === end.flips, `On/off variable: ${end.flips} changes, ${F} sent`);
    await c.ok("TEL 0"); await c.mode("IDLE");
  } },
  range: { needs: "bench", run: async (c, p) => {
    const us = p.sensor === "US", K = us ? "U" : "L", unit = us ? "cm" : "mm", name = us ? "ultrasonic" : "LIDAR";
    if (p.restart) await c.restart();
    await c.mode(us ? "US" : "LIDAR");
    const now = () => { const x = c.last(K); return x ? x.v : "-"; };
    const readN = async ms => { const xs = await c.collect(K, ms, () => `Reading ${now()} ${unit}`); return xs; };
    for (const pt of c.cmp ? [] : p.points || []) {
      const r = await c.step(`Place the target ${pt.d} ${unit} from the ${name}, square to it. Press Read when it is steady.`, { buttons: ["Read", "Skip"], live: () => `Reading ${now()} ${unit}` });
      if (r.btn === "Skip") continue;
      const xs = await readN(1000), v = med(xs.map(x => x.v)); c.rec(pt.k, v);
      if (pt.pass != null) c.sub(pt.pass, pt.far ? v >= 1000 : c.inLimit(pt.k), `${pt.d} ${unit} reads ${v}`);
      if (pt.follow != null) c.sub(pt.follow, xs.length >= 5, `${xs.length} readings in 1 s`);
    }
    if (p.open) {
      await c.step(`Aim the ${name} at open space, nothing within ${us ? "4 m" : "1.3 m"}. Press Read.`, { buttons: ["Read"], live: () => `Reading ${now()} ${unit}` });
      const m = c.mark(); const xs = await readN(2200), v = med(xs.map(x => x.v)), ps = med(c.since(m, "P").map(x => x.n));
      if (p.open.k) c.rec(p.open.k, v);
      if (p.open.pass != null) c.sub(p.open.pass, us ? v === -1 : v >= 1000, `Open space reads ${v}`);
      if (p.rt) c.rec(p.rt, +(med(xs.map(x => x.us)) / 1000).toFixed(2));
      if (p.lr) c.rec(p.lr, ps);
      if (p.ps) c.rec(c.fast === "0" && p.ps0 ? p.ps0 : p.ps, ps);
      if (p.open.same != null) c.sub(p.open.same, ps >= 10000, `${ps} passes/s with no target`);
    }
    if (p.unplug && !c.cmp) {
      await c.step(`Unplug the ${name} connector, then press Read.`, { buttons: ["Read"] });
      if (p.unplug.restart) { await c.restart(); await c.mode(us ? "US" : "LIDAR"); }
      const m = c.mark(); const xs = await readN(3000), vals = xs.map(x => x.v), lo = Math.min(...c.since(m, "P").map(x => x.n));
      const steady = vals.length && vals.every(v => v === -1);
      if (p.unplug.k) c.rec(p.unplug.k, steady ? -1 : vals.find(v => v !== -1));
      if (p.unplug.pass != null) c.sub(p.unplug.pass, steady, steady ? "Unplugged reads a steady -1" : `Unplugged read ${[...new Set(vals)].slice(0, 5).join(", ")}`);
      if (p.unplug.low) c.rec(p.unplug.low, lo);
      if (p.unplug.recover || p.unplug.recoverPass != null) {
        await c.step(`Plug the ${name} back in, and press Plugged in at the same moment.`, { buttons: ["Plugged in"] });
        const t0 = Date.now(), ok = await c.next(x => x.k === K && x.v > 0, 10000);
        const s = ok ? +((Date.now() - t0) / 1000).toFixed(1) : "none in 10 s"; if (p.unplug.recover) c.rec(p.unplug.recover, s);
        if (p.unplug.recoverPass != null) c.sub(p.unplug.recoverPass, ok && s <= (p.unplug.within || 2), `Reading back ${ok ? s + " s" : "never"} after plugging in`);
      } else {
        await c.step(`Plug the ${name} back in.`, { buttons: ["Done"] });
        if (p.unplug.restart) await c.restart();
      }
    }
    if (p.cold && !c.cmp) {
      await c.step(`Unplug the ${name} again, then press Restart.`, { buttons: ["Restart"] });
      await c.restart(); await c.mode(us ? "US" : "LIDAR"); await c.wait(1000);
      await c.step(`Plug the ${name} in, and press Plugged in at the same moment.`, { buttons: ["Plugged in"] });
      const t0 = Date.now(), ok = await c.next(x => x.k === K && x.v > 0, 10000);
      const s = ok ? +((Date.now() - t0) / 1000).toFixed(1) : "none in 10 s"; c.rec(p.cold.k, s);
      if (p.cold.pass != null) c.sub(p.cold.pass, ok && s <= 2, `Reading back ${ok ? s + " s" : "never"} after a cold start`);
    }
  } },
  sdboot: { needs: "bench", run: async (c, p) => {
    await c.step(p.prompt, { buttons: ["Done"] });
    const lib = await c.restart(), line = lib.join(" ");
    if (p.expect === "none") { const m = line.match(/no SD card, not logging \(checked in (\d+) ms\)/); if (m) c.rec(p.k, +m[1]); c.sub(0, !!m, m ? "No-card message appeared" : "No-card message missing: " + (line || "nothing printed")); }
    if (p.expect === "exfat") c.sub(0, /exFAT, not logging/.test(line), /exFAT/.test(line) ? "exFAT message appeared" : "exFAT message missing: " + (line || "nothing printed"));
    await c.mode("IN"); const ok = await c.next(x => x.k === "P", 2500);
    c.sub(1, !!ok, ok ? `Robot runs: ${ok.n} passes/s` : "No loop activity after start-up");
  } },
  sdfull: { needs: "bench", run: async c => {
    await c.step("Upload the bench firmware built with ME2110_SDLOG_PREALLOC (64UL * 1024UL), then put Card A in the slot.", { buttons: ["Done"] });
    const lib = await c.restart();
    if (!c.sub(null, lib.some(l => /logging to/.test(l)), lib[0] || "No SD message")) return;
    await c.mode("IN"); const t0 = Date.now();
    const full = await c.step("Logging. Waiting for the file to fill (15 to 30 s).", { until: x => x.k === "lib" && /log file is full/.test(x.text), timeout: 120000, buttons: ["Stop waiting"], live: () => `${Math.round((Date.now() - t0) / 1000)} s` });
    if (full.msg) c.rec("t", Math.round((Date.now() - t0) / 100) / 10);
    const ok = await c.next(x => x.k === "P", 2500);
    c.sub(0, !!full.msg && !!ok, full.msg ? `Robot still running after "file is full": ${ok ? ok.n + " passes/s" : "no"}` : "The file-full message never came");
  } },
  cardpull: { needs: "bench", run: async c => {
    const session = async (say, k) => {
      await c.step("Put Card A fully into the slot.", { buttons: ["Done"] });
      const lib = await c.restart(); c.sub(null, lib.some(l => /logging to/.test(l)), lib[0] || "No SD message");
      await c.mode("TM"); await c.tm(); c.send("M 1 1 150");
      const m = c.mark();   // the stall happens the moment the card goes, before Done is pressed
      await c.step(say, { buttons: ["Done"], live: () => { const s = c.since(m, "tS"); return `Largest gap so far ${Math.max(0, ...s.map(x => x.a))} ms`; } });
      const t0 = Date.now();
      await c.collect("tS", 10000, () => `Watching ${Math.max(0, 10 - Math.round((Date.now() - t0) / 1000))} s more`);
      const fr = c.since(m, "tS").filter(x => x.at >= t0 - 1000 || x.a > 1);
      const a = Math.max(0, ...fr.map(x => x.a)); c.rec(k, a);
      const after = c.since(m, "tS").filter(x => x.at >= t0);
      c.sub(0, after.length >= 120 && c.since(m, "P").length >= 8, `${after.length} frames in the 10 s after, largest gap ${a} ms`);
      c.send("M 1 1 0"); link.send(RS + "?X");
    };
    await session("Pull the card out of the slot now, then press Done. Leave everything else running.", "p");
    await session("Tap the card partly out and back in, as vibration would, then press Done.", "t");
    c.sub(1, true, "Gaps recorded. Under 20 ms means a loose card is harmless.");
  } },
  timeline: { needs: "tm", run: async c => {
    if (link.kind === "bench") throw new Error("This test needs a Timeline sketch from the State Builder on the Teensy, not the bench firmware. Upload one, then connect again.");
    await c.tm();
    const cmds = m => c.since(m, "tE").filter(x => /^(m\d|o\d)$/.test(x.key));
    const tr = () => { const s = c.last("tS"); return s ? s.tr : null; };
    if (tr() !== 0) { await c.step("Open the track and hold it open for 2 s.", { until: x => x.k === "tS" && x.tr === 0, buttons: ["It is open"] }); await c.wait(2000); }
    const m0 = c.mark();
    await c.step("Close the track to start the match.", { until: x => x.k === "tS" && x.tr === 1 });
    const first = await c.next(x => x.k === "tE" && /^(m\d|o\d)$/.test(x.key) && !/^1,0$|^0$/.test(x.val), 3000, m0);
    if (first) c.log(`Opening move: ${first.key}=${first.val} at ${first.t} ms`);
    await c.step("About 10 s into the match, flick the track open and closed in well under 1 s. Leave it closed, then press Done.", { buttons: ["Done"], live: () => { const s = c.last("tS"); return s ? `Match clock ${Math.round((+s.w || 0) / 1000)} s, track ${s.tr ? "closed" : "open"}` : ""; } });
    const mf = c.mark() - 0;
    const gs = c.since(m0, "tE").filter(x => x.key === "g");
    const offAt = gs.filter(x => x.val === "0").pop(), onAt = gs.filter(x => x.val === "1").pop();
    c.sub(0, !!offAt && !!onAt && onAt.t > offAt.t, offAt ? `Gate closed and reopened (${onAt ? onAt.t - offAt.t : "?"} ms blocked)` : "The gate never closed during the flick");
    await c.wait(1500);
    const again = cmds(mf).filter(x => first && x.key === first.key && x.val === first.val);
    const clk = c.since(mf, "tS").map(x => +x.w || 0);
    c.sub(1, !again.length && clk.every((v, i) => !i || v >= clk[i - 1]), again.length ? "The opening move ran again after the flick" : "Sequence carried on, match clock never reset");
    await c.step("Open the track and hold it open for over 2 s, then close it.", { until: x => x.k === "tS" && x.tr === 1 && c.since(mf, "tS").filter(y => y.tr === 0).length >= 30, buttons: ["Done"] });
    const mr = c.mark() - 1; await c.wait(1500);
    const re = cmds(mr).filter(x => first && x.key === first.key && x.val === first.val);
    c.sub(2, !!re.length, re.length ? "Held open: the sequence started again from zero" : "Held open: the opening move did not run again");
    await c.step("With the track closed, turn #3 OFF, then ON again. Press Done once the Teensy is back.", { buttons: ["Done"] });
    const mb = c.mark(); await c.tm(); await c.wait(1500);
    // Commands made at power-up come before streaming starts, so read the first snapshots: their
    // time stamp is milliseconds since the Teensy started.
    const fr = c.since(mb, "tS"), busy = x => x.kv.m1 !== "1,0" || x.kv.m2 !== "1,0" || String(x.kv.o || "").split(",").includes("1");
    const hit = fr.find(busy), f0 = fr[0];
    c.rec("bo", hit ? `Outputs on ${(hit.t / 1000).toFixed(1)} s after power-up with the track closed (m1=${hit.kv.m1}, m2=${hit.kv.m2}, o=${hit.kv.o})` : `No output commanded in the first ${f0 ? (fr[fr.length - 1].t / 1000).toFixed(1) : "?"} s after power-up`);
  } },
  telemon: { needs: "tm", run: async (c, p) => {
    if (link.kind === "bench") { if (!link.started) await c.start(); await c.mode("TM"); }
    await c.tm();
    for (const ph of p.phases) {
      await c.step(ph.say, { buttons: ["Measure"] });
      const fr = await c.collect("tS", 3000, () => "Measuring for 3 s");
      if (p.fps) c.rec(p.fps, +(fr.length / 3).toFixed(1));
      if (p.drop) c.rec(p.drop, fr.reduce((s, x) => s + x.d, 0));
      if (ph.a) c.rec(ph.a, med(fr.map(x => x.a)));
    }
    c.log("Disconnect here before connecting the Logic Sandbox: only one program can hold the port.");
  } }
  };

  // ---------- SD RUN files
  function parseRun(text) {
    const body = text.replace(/[\x00\xff\ufffd]+$/, ""), o = { bytes: body.length, closures: 0, first: null, last: null, stats: 0 };
    let tr = null;
    for (const l of body.split("\n")) {
      if (l[0] !== RS) continue;
      if (l.startsWith(RS + "#sd open")) { l.replace(/(\w+)=(\S+)/g, (_, a, b) => { o[a] = b; }); if (o.trimmed) o.trimmedSize = +o.trimmed.split(":")[1]; }
      else if (l.startsWith(RS + "#sd t=")) { o.stats++; const kv = {}; l.replace(/(\w+)=(\S+)/g, (_, a, b) => { kv[a] = +b; });
        for (const k of ["wmax_us", "gapmax", "hi"]) o[k] = Math.max(o[k] || 0, kv[k] || 0);
        for (const k of ["busy", "over", "wn"]) o[k] = kv[k]; }
      else if (l.startsWith(RS + "#sd full")) o.full = true;
      else if (l[1] === "S") { const t = +l.slice(3).split(" ")[0], m = l.match(/ tr=(\d)/); if (o.first == null) o.first = t; o.last = t; if (m) { const v = +m[1]; if (tr === 0 && v === 1) o.closures++; tr = v; } }
    }
    o.seconds = o.first != null ? (o.last - o.first) / 1000 : 0;
    o.growth = o.seconds > 0 ? +(o.bytes / 1024 / o.seconds).toFixed(2) : null;
    return o;
  }
  function readFile(t, i, file) {
    const spec = t.sdfile.files[i], r = tr(t.id);
    file.text().then(text => {
      const o = parseRun(text), c = new Ctx(t, r);
      c.log(`${spec.label || "RUN file"}: ${file.name}, ${o.bytes} bytes, ${o.seconds.toFixed(1)} s, ${o.stats} #sd lines${o.full ? ", file full" : ""}`);
      for (const [field, k] of Object.entries(spec.map || {})) { const v = field === "trimmed" ? o.trimmedSize : o[field]; if (v != null && v !== "") c.rec(k, v); else c.log(`No ${field} in this file`); }
      for (const ch of spec.pass || []) { const v = o[ch.f]; c.sub(ch.i, ch.eq != null ? v === ch.eq : ch.max != null ? v <= ch.max : v != null, `${ch.label || ch.f}: ${v ?? "none"}`); }
      applySubs(c);
    });
  }

  // ---------- running
  function applySubs(c) {
    for (const [i, ok] of Object.entries(c.subs)) { c.r.c[i] = ok; }
    save(); renderTest(); renderSide(); renderTop();
  }
  async function start(t) {
    if (run) return;
    const spec = t.auto, rt = R[spec.r], r = tr(t.id);
    if (!rt) return;
    if (!link || !(st.status === "ready" || (rt.needs === "tm" && st.status === "waiting"))) { flashCard("Connect the Teensy first."); return; }
    if (rt.needs === "bench" && link.kind !== "bench") { flashCard("This test needs the bench firmware (ME2110_Bench.ino) on the Teensy."); return; }
    // A test with v1.2.0 comparison fields, run on a build that reports fast inputs 0, records only
    // those fields and leaves the default build's results and pass lines alone.
    const cmpKeys = new Set((JSON.stringify(spec).match(/"(k0|ps0)":"[^"]+"/g) || []).map(x => x.split(":")[1].replace(/"/g, "")));
    const cmp = cmpKeys.size > 0 && hello().fast === "0";
    if (!cmp) r.log = [];
    r.sim = useSim;   // results from the Simulated Teensy stay labelled until cleared or rerun on hardware
    const c = new Ctx(t, r); c.cmp = cmp; c.cmpKeys = cmpKeys; run = c;
    c.log(cmp ? `Comparison run on a v1.2.0 build (fast inputs 0), ${nowStamp()}: only the v1.2.0 fields are recorded` : `Automated run, ${nowStamp()}`);
    try {
      if (rt.needs === "bench" && !link.started) await c.start();
      await rt.run(c, spec);
      c.log("Automated steps finished. Review the results, then mark the test.");
    } catch (e) {
      if (e instanceof Stop) c.log("Stopped."); else c.log("✗ " + (e.message || e));
      try { if (link.kind === "bench") { link.send("M 1 1 0"); link.send("M 2 1 0"); for (let d = 1; d <= 4; d++) link.send(`D ${d} 0`); link.send("COMP 0"); link.send("MODE IDLE"); } } catch (_) {}
    }
    run = null; applySubs(c);
  }
  function stop() { if (!run) return; run.cancelled = true; clearTimeout(run.sleep); if (run.cancelPrompt) run.cancelPrompt(); for (const w of st.waiters.splice(0)) { clearTimeout(w.timer); w.resolve(null); } }
  let flashMsg = "";
  function flashCard(s) { flashMsg = s; renderCard(); setTimeout(() => { flashMsg = ""; renderCard(); }, 5000); }

  // ---------- the card in each test
  function cardHtml(t) {
    if (!t.auto && !t.sdfile) return "";
    const r = (run && run.t.id === t.id) ? run.r : tr(t.id);
    const busy = run && run.t.id === t.id, other = run && run.t.id !== t.id;
    const rt = t.auto && R[t.auto.r];
    const ready = !!link && (rt && rt.needs === "tm" ? st.status === "ready" || st.status === "waiting" : st.status === "ready" && link.kind === "bench");
    let h = `<div class="card auto" id="autocard"><h3>Automated steps</h3>`;
    if (r && r.sim && !busy) h += `<p class="warn" style="margin:0 0 10px">These results came from the Simulated Teensy, not hardware. Run the test again with the robot connected, or clear them on the Results page.</p>`;
    if (t.auto) {
      if (!busy) h += `<p class="hint" style="margin-top:0">${esc(t.auto.note || (rt && rt.needs === "tm" ? "Needs a sketch with robot.telemetry(true) on the Teensy. The runner prompts each action and reads the telemetry." : "Needs ME2110_Bench.ino on the Teensy. The runner prompts each action, checks what the firmware reports, and fills in the values below."))}</p>
        ${rt && rt.needs === "bench" ? (() => { const fw = fileRows(["ME2110_Bench.ino"])[0]; return fw ? `<div class="frow" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:4px 0 8px"><span class="hint" style="margin:0">Bench firmware:</span><span class="fget">${fileGet(fw)}</span></div><p class="msg" id="filemsg2" role="status"></p>` : ""; })() : ""}
        <div class="bar" style="margin:8px 0"><button type="button" class="btn pri" data-auto="run" ${ready && !other ? "" : "disabled"}>Run automated steps</button>${ready ? "" : `<span class="hint">${other ? "Another test is running." : "Connect the Teensy above first."}</span>`}</div>`;
      else h += `<div class="prompt" aria-live="assertive"><p class="ptext">${esc(run.prompt || "Working")}</p><p class="plive">${run.live ? esc(run.live()) : ""}</p>
        <div class="bar">${run.buttons.map((b, i) => `<button type="button" class="btn${i === run.buttons.length - 1 ? " pri" : ""}" data-auto="pick" data-b="${esc(b)}">${esc(b)}</button>`).join("")}<button type="button" class="btn" data-auto="stop">Stop</button></div></div>`;
    }
    if (t.sdfile && !t.auto) h += `<p class="hint" style="margin-top:0">Reads a RUN file from the card: the open line, every #sd line and the track closures. Values fill in below.</p>`;
    if (t.sdfile) h += `<div class="bar" style="margin:8px 0">${t.sdfile.files.map((f, i) => `<label class="btn" for="sdf-${i}" style="display:inline-flex;align-items:center">${esc(f.button || "Read RUN file")}</label><input type="file" class="sr" id="sdf-${i}" data-sdfile="${i}" accept=".txt,.TXT">`).join("")}</div>`;
    if (flashMsg) h += `<p class="hint" style="color:var(--bad)">${esc(flashMsg)}</p>`;
    return h + `<div class="alogwrap">${logHtml(r, busy)}</div></div>`;
  }
  function logHtml(r, busy) {
    const log = (r && r.log) || [];
    const n = log.filter(x => x[0] === "✓").length, f = log.filter(x => x[0] === "✗").length;
    return log.length ? `<details class="alog"${busy ? " open" : ""}><summary>Automation log: ${n} ${n === 1 ? "check" : "checks"} passed, ${f} failed</summary><ul>${log.map(x => `<li class="${x[0] === "✓" ? "ok" : x[0] === "✗" ? "no" : ""}">${esc(x)}</li>`).join("")}</ul></details>` : "";
  }
  // Log lines update only the log, so a prompt's buttons are never rebuilt under the pointer.
  function renderLog(t) { const el = $("#autocard .alogwrap"); if (el && run_cur() === t.id) { const r = run && run.t.id === t.id ? run.r : tr(t.id); el.innerHTML = logHtml(r, !!run); const ul = el.querySelector("ul"); if (ul) ul.scrollTop = ul.scrollHeight; } }
  let rafPending = false;
  function renderCard(soft) {
    const el = $("#autocard"); if (!el) return;
    const t = seqTests().find(x => x.id === run_cur()); if (!t) return;
    // Live updates touch only the readout line, so the buttons stay put while messages stream in.
    if (soft) { if (rafPending) return; rafPending = true; requestAnimationFrame(() => { rafPending = false; const pl = $("#autocard .plive"); if (pl && run && run.live) pl.textContent = run.live(); }); return; }
    el.outerHTML = cardHtml(t);
  }
  function click(b) {
    const a = b.dataset.auto;
    if (a === "connect") { if (!link) makeLink(); link.connect(); }
    else if (a === "disconnect") { stop(); link.disconnect(); }
    else if (a === "run") { const t = seqTests().find(x => x.id === run_cur()); if (t) start(t); }
    else if (a === "stop") stop();
    else if (a === "pick" && run && run.pick) run.pick(b.dataset.b);
  }
  function change(el, ev) {
    if (el.id === "simtog") { useSim = el.checked; store.set("bench:sim", useSim); stop(); makeLink(); renderAll(); return true; }
    if (el.dataset.sim !== undefined) { simAct(el, ev); return true; }
    if (el.dataset.sdfile !== undefined && el.files && el.files[0]) { const t = seqTests().find(x => x.id === run_cur()); if (t) readFile(t, +el.dataset.sdfile, el.files[0]); el.value = ""; return true; }
    return false;
  }
  function simButton(b) { if (b.dataset.sim === undefined) return false; if (b.dataset.sim === "sw") { const n = +b.dataset.n; sim.hold(n, sim.bench.sw[n] ? 0 : 1); renderSim(); } else simAct(b, "click"); return true; }
  document.addEventListener("toggle", e => { if (e.target.id === "simdet") store.set("bench:simclosed", !e.target.open); }, true);
  makeLink();
  return window.benchAuto = { cardHtml, renderBar, renderSim, click, change, simButton, start, stop, parseRun, routines: R, get sim() { return sim; }, get link() { return link; }, get running() { return !!run; } };
})();
