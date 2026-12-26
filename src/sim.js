// Simulated Teensy for rehearsing the automated tests without hardware, and for this repo's own
// tests. It answers like ME2110_Bench.ino on the me2110 library (fast inputs 1 by default:
// switches sampled by the 1 kHz tick while a debounce window is set, range sensor reads that do
// not wait; 0 or none for v1.2.0 behavior), or like a generated Timeline sketch with telemetry on. The bench is a set of plain values that the Simulated bench panel (or a test)
// changes: track, switches, encoder, pot, targets, SD card.
class Sim {
  constructor() {
    this.out = () => {}; this.lost = () => {};
    this.sketch = "bench"; this.fast = "1"; this.cpr = 48;
    this.holdClosure = true;   // false: the library before PR 13, where a second read misses a closure the first one reported
    this.bench = { track: 0, sw: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bounce: true, pot: 512, enc: 0, us: 50, usPlug: true, lidar: 300, lidarPlug: true, card: "none" };
    this.attached = false; this.run = 0; this.T0 = Date.now(); this.boot();
    this.tick = setInterval(() => this.step(), 5);
  }
  now() { return Date.now() - this.T0; }
  boot() {
    this.T0 = Date.now();   // millis() counts from each power-up
    this.f = { started: false, mode: "IDLE", deb: 0, slow: 0, pin: 4, sens: [0, 0], md: [0, 1, 1], ms: [0, 0, 0], d: [0, 0, 0, 0, 0], comp: false, compLoop: false, gate: true, gateCand: 0, gateSince: 0, timerRunning: false, hog: 0, pump: false, tel: false, streaming: false, logging: false, sdFailed: false, lastCmd: this.now(), live: false };
    this.cnt = { presses: 0, edges: 0, last: 0, lastRep: "" }; this.btnLast = []; this.encRef = 0; this.lastO = ""; this.lastT = -1; this.lastW = -1; this.passes = 0; this.lastP = this.now(); this.lastS = 0; this.lastSens = 0; this.lastN = 0; this.lastEncRep = null; this.lastHello = 0; this.lastRead = 0; this.stall = 0;
    this.lidarInit = false; this.lidarOk = false; this.lastRetry = 0; this.tl = null; this.lastA = 0; this.bootAt = this.now();
  }
  attach(on) { this.attached = on; }
  say(l) { if (this.attached) setTimeout(() => this.out(l), 0); }
  raw(n) { return n === 1 ? this.bench.track : this.bench.sw[n] || 0; }
  // The library's readButton(): raw unless debounce is set (a slow loop defeats the filter, as on hardware)
  readButton(n) { return this.raw(n); }
  // Press: a closure held ms long. Bounce adds two extra falling edges on a real switch.
  // Press: a closure held ms long. A real switch bounces: two extra falling edges, which a fast
  // loop with no filter also counts as presses. Fast inputs latch a closure until the next read.
  press(n, ms) {
    const b = this.bench, f = this.f, counting = (f.mode === "COUNT" || f.mode === "TWICE") && f.pin === n, bounce = b.bounce && ms > 30;
    if (this.fast === "1" && f.deb > 0 && ms <= f.deb) { if (counting) this.cnt.edges += 1; return; }   // filtered out
    b.sw[n] = 1;
    if (counting) { this.cnt.edges += bounce ? 3 : 1; if (bounce && !f.deb && f.slow < 5) this.cnt.presses += 2; if (this.fast === "1" && f.deb > 0 && f.slow <= 200) this.cnt.latched = true; }
    setTimeout(() => { b.sw[n] = 0; }, ms || 120);
  }
  hold(n, v) { if (n === 1) this.bench.track = v; else { if (v && !this.bench.sw[n] && (this.f.mode === "COUNT" || this.f.mode === "TWICE") && this.f.pin === n) this.cnt.edges += this.bench.bounce ? 3 : 1; this.bench.sw[n] = v; } }
  // The pulse generator: ms is 10, or 25 with its pin 3 jumpered to GND.
  pulses(count, ms, period) { let i = 0; const go = () => { if (i++ >= count) return; this.press(4, ms); setTimeout(go, period); }; go(); }
  turn(counts) { this.bench.enc += counts; this.encDir = counts > 0 ? 1 : -1; }
  power(on) {
    if (!on) { this.offline = true; this.lost(); return; }
    this.offline = false; this.boot(); if (this.sketch === "timeline") this.tlBoot();
    if (this.back) this.back();
  }
  restart() { this.say("OK RESTART"); setTimeout(() => { this.power(false); setTimeout(() => this.power(true), 700); }, 60); }
  pullCard() { if (this.f.logging) { this.f.logging = false; this.stall = 1040; setTimeout(() => this.say("me2110: SD card write failed, logging stopped. The file holds everything up to this point."), 1050); } this.bench.card = "none"; }
  cmd(line) {
    if (this.offline) return;
    this.f.lastCmd = this.now();
    if (line[0] === "\x1e") return this.tm(line.slice(1));
    if (this.sketch !== "bench") return;   // a sketch that never reads Serial
    const [a, b, c, d] = line.trim().split(/\s+/), v1 = +b || 0, v2 = +c || 0, v3 = +d || 0, f = this.f;
    if (a === "?") return this.hello();
    if (a === "HB") return;
    if (a === "START") { if (!f.started) { f.started = true; this.probe(); } return this.say("READY"); }
    if (a === "RESTART") return this.restart();
    if (!f.started) return this.say("ERR send START first");
    switch (a) {
      case "MODE": this.setMode(b); break;
      case "DEB": f.deb = v1; this.say("OK DEB"); break;
      case "SLOW": f.slow = v1; this.say("OK SLOW"); break;
      case "PIN": f.pin = v1; this.lastW = -1; this.say("OK PIN"); break;
      case "SENS": f.sens = [v1, v2]; this.say("OK SENS"); break;
      case "ZERO": this.cnt = { presses: 0, edges: 0, last: 0, lastRep: "" }; this.encRef = this.bench.enc; this.lastEncRep = null; this.say("OK ZERO"); break;
      case "M": if (v1 === 1 || v1 === 2) { f.md[v1] = v2; f.ms[v1] = v2 === 1 || v2 === 2 ? Math.max(0, Math.min(255, v3)) : 0; f.live = true; } else this.say("OK M ignored"); break;
      case "D": if (v1 >= 1 && v1 <= 4) { f.d[v1] = v2 === 1 ? 1 : 0; f.live = true; } else this.say("OK D ignored"); break;
      case "COMP": this.comp(!!v1); this.say("OK COMP"); break;
      case "COMPLOOP": f.compLoop = !!v1; this.say("OK COMPLOOP"); break;
      case "PUMP": f.pump = !!v1; this.say("OK PUMP"); break;
      case "R": this.say("R " + f.pin + " " + this.raw(f.pin)); break;
      case "ISR": this.isr(!!v1); this.say("OK ISR"); break;
      case "TEL": f.tel = !!v1; if (!v1) f.streaming = false; this.say("OK TEL"); break;
      default: this.say("ERR unknown");
    }
  }
  hello() { this.say(`HELLO ME2110-BENCH 1 lib=1.3.0 fast=${this.fast} tel=1 sdlog=1 built=Dec_10_2026_09:00:00`); }
  probe() {
    const c = this.bench.card;
    if (c === "none") return this.say("me2110: no SD card, not logging (checked in 3 ms)");
    if (c === "exfat") return this.say("me2110: SD card is formatted exFAT, not logging. Use a card of 32 GB or less formatted FAT32.");
    this.run++; this.f.logging = true; this.say(`me2110: SD card found, logging to RUN_${String(this.run).padStart(4, "0")}.TXT`);
    if (this.prealloc) setTimeout(() => this.f.logging && this.say("me2110: SD log file is full, logging stops. Power-cycle to start a new file."), this.prealloc);
  }
  comp(on) { const f = this.f; if (on) { if (f.comp) return; f.comp = true; f.gate = false; f.gateCand = 0; f.gateSince = this.now(); if (f.hog < 4) f.timerRunning = true; } else { f.comp = false; f.gate = true; f.timerRunning = false; } }
  updateGate() { const f = this.f, t = this.bench.track; if (!f.comp) return; if (t !== f.gateCand) { f.gateCand = t; f.gateSince = this.now(); } if (!!f.gateCand !== f.gate && this.now() - f.gateSince >= 20) f.gate = !!f.gateCand; }
  setMode(m) {
    const f = this.f;
    if (["OUT", "GATE", "FALLBACK", "TM", "ISR"].includes(f.mode)) { this.isr(false); f.ms = [0, 0, 0]; f.d = [0, 0, 0, 0, 0]; f.live = false; }
    f.mode = m; if (m === "ISR" && !f.isr) f.isr = { on: false, ticks: 0, sent: 0, sentAt: 0, flag: 0 };
    this.btnLast = []; this.lastO = ""; this.lastT = -1; this.lastW = -1; this.cnt = { presses: 0, edges: 0, last: 0, lastRep: "" }; f.pump = false;
    if (m === "FALLBACK") { f.hog = f.timerRunning ? 3 : 4; this.say("TM " + f.hog); }
    this.say("OK MODE " + m);
  }
  // ISR mode: a 1 kHz interrupt calls the library and switches DO1 every 200 ms, while loop() changes
  // a watched counter on every pass and a watched bool every 10 ms.
  isr(on) {
    const f = this.f, q = f.isr, now = this.now(); if (!q || q.on === on) return;
    if (on) { Object.assign(q, { on, flips: 0, switches: 0, t0: now }); f.live = true; return; }
    this.isrStep(now); q.on = false; f.live = false;
    if (f.d[1]) this.isrDo1(now);
    this.say(`I ${now} ${q.ticks} ${q.flips} ${q.switches} ${(now - q.t0) * 2}`);
  }
  isrDo1(now) { const f = this.f; f.d[1] = f.d[1] ? 0 : 1; f.isr.switches++; this.say(`O ${now} ${this.outputs()}`); this.ev(now, "o1=" + f.d[1]); }
  ev(t, s) { if (this.f.streaming) this.say(`\x1eE ${t} ${s}`); }
  isrStep(now) {
    const q = this.f.isr;
    if (q.on) {
      q.ticks += 250;
      while (now - q.t0 >= (q.flips + 1) * 10) { q.flips++; q.flag ^= 1; this.ev(now, `w1=${q.flag ^ 1}>${q.flag}`); }
      while (now - q.t0 >= (q.switches + 1) * 200) this.isrDo1(now);
    }
    // library: a changing number sends at most one event per 20 ms, and the latest value follows
    if (q.ticks !== q.sent && now - q.sentAt >= 20) { this.ev(now, `w0=${q.sent}>${q.ticks}`); q.sent = q.ticks; q.sentAt = now; }
  }
  outputs() {
    const f = this.f, on = f.gate, mc = n => !on || !f.ms[n] ? "0" : f.md[n] === 2 ? "R" : "F";
    const blink = n => mc(n) === "R" ? (Math.floor(this.now() / 100) % 2) : mc(n) === "F" ? 1 : 0;
    return `${mc(1)} ${mc(2)} ${blink(1)} ${blink(2)} ${[1, 2, 3, 4].map(i => on && f.d[i] ? 1 : 0).join("")}`;
  }
  // One simulated pass of loop(), or several when the loop is fast. Returns the pass duration in ms.
  passMs() {
    const f = this.f, fast = this.fast === "1";
    let ms = 0.02;
    const usT = this.bench.usPlug && this.bench.us != null && this.bench.us < 400 ? this.bench.us * 0.058 : 30;
    if (!fast && (f.mode === "US" || (f.mode === "IN" && f.sens[0]))) ms += usT;
    if (!fast && (f.mode === "LIDAR" || (f.mode === "IN" && f.sens[1]))) ms += this.bench.lidarPlug ? 33 : 50;
    return ms + f.slow;
  }
  step() {
    if (this.offline) return;
    const now = this.now(), f = this.f;
    if (this.sketch === "timeline") return this.tlStep(now);
    if (!f.started) { if (this.attached && now - this.lastHello >= 500) { this.lastHello = now; this.hello(); } return; }
    if (f.live && now - f.lastCmd > 600) { f.ms = [0, 0, 0]; f.d = [0, 0, 0, 0, 0]; this.isr(false); f.live = false; this.say("WD"); }
    if (f.comp && (f.timerRunning || f.pump)) this.updateGate();
    const pm = this.passMs();
    if (now - this.lastRead < pm && pm > 1) return;   // a slow pass is still running
    const n = pm > 1 ? 1 : Math.round(5 / pm);
    this.passes += n; this.lastRead = now;
    const fast = this.fast === "1";
    switch (f.mode) {
      case "IN":
        for (let i = 1; i <= 9; i++) { const v = this.readButton(i); if (v !== this.btnLast[i]) { this.btnLast[i] = v; this.say(`E ${now} ${i} ${v}`); } }
        if (now - this.lastS >= 100) { this.lastS = now; this.say(`S ${now} ${this.bench.pot} ${this.bench.enc - this.encRef}`); }
        if (f.sens[0] && now - this.lastSens >= 100) { this.lastSens = now; this.say(`U ${now} ${this.usVal()} ${fast ? 40 : Math.round(this.passMs() * 1000)}`); }
        if (f.sens[1] && now - this.lastSens2 >= 100 || f.sens[1] && this.lastSens2 == null) { this.lastSens2 = now; this.say(`L ${now} ${this.lidarVal()} ${fast ? 60 : 33000}`); }
        break;
      case "COUNT": {
        // A tap shorter than the pass is missed unless switches are timer-sampled (fast inputs).
        // Fast inputs with a debounce window: a closure since the last read is reported once,
        // while the sketch is polling (reads no more than 200 ms apart).
        const v = fast && f.deb > 0 ? (this.raw(f.pin) || this.cnt.latched ? 1 : 0) : this.raw(f.pin);
        this.cnt.latched = false;
        if (v && !this.cnt.last) this.cnt.presses++;
        this.cnt.last = v;
        const rep = this.cnt.presses + " " + this.cnt.edges;
        if (rep !== this.cnt.lastRep) { this.cnt.lastRep = rep; this.say("C " + rep); }
        break; }
      case "TWICE": {
        const raw = this.raw(f.pin), saved = fast && f.deb > 0 && this.cnt.latched, k = this.cnt;
        const v1 = raw || saved ? 1 : 0, v2 = raw || (saved && this.holdClosure) ? 1 : 0;
        k.latched = false;
        if (v1 && !k.last) k.presses++;
        if (v2 && !k.last2) k.second = (k.second || 0) + 1;
        k.last = v1; k.last2 = v2;
        const rep = `${k.presses} ${k.edges} ${k.second || 0}`;
        if (rep !== k.lastRep) { k.lastRep = rep; this.say("C " + rep); }
        break; }
      case "RESYNC": this.rawReport(now); break;
      case "ENC": { const c = this.bench.enc - this.encRef; if (c !== this.lastEncRep && now - this.lastN >= 100) { this.lastEncRep = c; this.lastN = now; this.say(`N ${c} ${this.encDir || 0}`); } break; }
      case "US": if (now - this.lastSens >= 100) { this.lastSens = now; this.say(`U ${now} ${this.usVal()} ${fast ? 40 : Math.round(this.passMs() * 1000)}`); } break;
      case "LIDAR": if (now - this.lastSens >= 100) { this.lastSens = now; this.say(`L ${now} ${this.lidarVal()} ${fast ? 60 : 33000}`); } break;
      case "NEW":   // library v1.3.0: one new ultrasonic reading per 60 ms, one LIDAR reading per 33 ms, misses included
        if (now - (this.lastG || 0) >= 1000) { this.lastG = now; this.say(`G ${now} 16 ${this.usVal() < 0 ? 16 : 0} 30 ${this.lidarVal() < 0 ? 30 : 0}`); }
        break;
      case "ISR": this.isrStep(now); this.tmStream(now); break;
      case "OUT": case "GATE": case "TM": case "FALLBACK":
        if (f.compLoop) this.comp(true);
        if (f.mode === "FALLBACK") for (let i = 4; i <= 9; i++) { const v = this.readButton(i); if (v !== this.btnLast[i]) { this.btnLast[i] = v; this.say(`E ${now} ${i} ${v}`); } }
        this.rawReport(now);
        { const o = this.outputs(); if (o !== this.lastO) { this.lastO = o; this.say(`O ${now} ${o}`); } }
        if (f.mode === "TM") this.tmStream(now);
        break;
    }
    if (now - this.lastP >= 1000) { this.say("P " + Math.round(this.passes * 1000 / (now - this.lastP))); this.passes = 0; this.lastP = now; }
  }
  rawReport(now) {
    const t = this.bench.track; if (t !== this.lastT) { this.lastT = t; this.say(`T ${now} ${t}`); }
    const w = this.raw(this.f.pin); if (w !== this.lastW) { this.lastW = w; this.say(`W ${now} ${this.f.pin} ${w}`); }
  }
  usVal() { const b = this.bench; return !b.usPlug || b.us == null || b.us > 400 ? -1 : Math.round(b.us + (Math.random() - 0.5)); }
  // Released library: a LIDAR that fails (or is unplugged after its start) is never started again
  // until the Teensy restarts. With fast inputs on, the library retries once per second.
  lidarVal() {
    const b = this.bench, now = this.now();
    if (!b.lidarPlug) { this.lidarInit = true; this.lidarOk = false; return -1; }
    if (!this.lidarInit) { this.lidarInit = true; this.lidarOk = true; }
    if (!this.lidarOk) { if (this.fast === "1" && now - (this.lastRetry || 0) >= 1000) { this.lastRetry = now; this.lidarOk = true; } else return -1; }
    return b.lidar == null || b.lidar > 1200 ? 8190 : Math.round(b.lidar * (1 + (Math.random() - 0.5) * 0.02));
  }
  tm(c) {
    if (this.sketch === "bench" && !this.f.tel) return;
    if (c[0] !== "?") return;
    if (c[1] === "H") this.tmHelloOut();
    if (c[1] === "S") { this.f.streaming = true; this.lastSnap = 0; }
    if (c[1] === "X") this.f.streaming = false;
  }
  tmHelloOut() { this.say(this.sketch === "timeline" ? "\x1eH 1 me2110=1.3.0 built=Dec 10 2026 09:00:00 w=matchClock:u" : "\x1eH 1 me2110=1.3.0 built=Dec 10 2026 09:00:00 w=" + (this.f.isr ? "ticks:u,flag:b" : "")); }
  tmStream(now) {
    const f = this.f; if (!f.streaming) return;
    if (now - (this.lastSnap || 0) < 50) return;
    const gap = this.stall ? this.stall : 1; this.stall = 0; this.lastSnap = now;
    const o = this.outputs().split(" ");
    const m = n => o[n - 1] === "F" ? "1," + f.ms[n] : o[n - 1] === "R" ? "2," + f.ms[n] : "1,0";
    this.say(`\x1eS ${now} c=${f.comp ? 1 : 0} g=${f.gate ? 1 : 0} tr=${this.bench.track} o=${f.d.slice(1).join(",")} m1=${m(1)} m2=${m(2)} b=${this.bench.track},-,-,${this.bench.sw[4]},-,-,-,-,- u=- l=- p=${this.bench.pot} e=0,0 w=${this.tl ? this.tl.clock : f.isr ? f.isr.sent + "," + f.isr.flag : ""} a=${gap} d=0`);
  }
  // A generated Timeline sketch (State Builder robustness fix): a 1 s hold before the track counts
  // as open, then every block resets and the match clock restarts.
  tlBoot() { this.tl = { running: false, start: 0, openSince: null, clock: 0, cmds: { m1: "1,0", m2: "1,0", o1: 0 }, ev: [] }; this.f.comp = true; this.f.gate = false; this.f.gateSince = this.now(); this.f.timerRunning = true; }
  tlCmd(k, v, now) { if (this.tl.cmds[k] === v) return; this.tl.cmds[k] = v; if (this.f.streaming) this.say(`\x1eE ${now} ${k}=${v}`); }
  tlStep(now) {
    const tl = this.tl, f = this.f, prevGate = f.gate;
    this.updateGate();
    if (f.gate !== prevGate && f.streaming) this.say(`\x1eE ${now} g=${f.gate ? 1 : 0}`);
    const tr = this.bench.track;
    if (tr) { tl.openSince = null; if (!tl.running) { tl.running = true; tl.start = now; } }
    else if (tl.running) { if (tl.openSince == null) tl.openSince = now; if (now - tl.openSince >= 1000) { tl.running = false; tl.clock = 0; this.tlCmd("m1", "1,0", now); this.tlCmd("m2", "1,0", now); this.tlCmd("o1", 0, now); } }
    if (tl.running) {
      tl.clock = now - tl.start; const s = tl.clock / 1000;
      this.tlCmd("m1", s >= 0.1 && s < 6 ? "1,200" : "1,0", now);
      this.tlCmd("m2", s >= 6 && s < 9 ? "2,150" : "1,0", now);
      this.tlCmd("o1", s >= 9 && s < 12 ? 1 : 0, now);
    }
    if (f.streaming && now - (this.lastSnap || 0) >= 50) { this.lastSnap = now; this.say(`\x1eS ${now} c=1 g=${f.gate ? 1 : 0} tr=${tr} o=${tl.cmds.o1},0,0,0 m1=${tl.cmds.m1} m2=${tl.cmds.m2} b=${tr},-,-,-,-,-,-,-,- u=- l=- p=- e=0,0 w=${Math.round(tl.clock)} a=1 d=0`); }
  }
}
