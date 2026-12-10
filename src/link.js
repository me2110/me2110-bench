// USB serial link to the robot's Teensy (Web Serial, Chrome and Edge), after the Mechatronics
// Trainer's link. Lines from ME2110_Bench.ino and the library's own messages arrive as text.
// Lines starting with 0x1E are library telemetry frames. Reconnects on its own after a restart
// or an upload. Link.sim(sim) returns the same interface driven by the simulated Teensy.
// The link sends nothing until it hears from the sketch: the bench firmware announces itself
// with HELLO lines, and a plain-text byte sent to any other sketch would sit in its serial buffer
// and block the library's telemetry commands. kind is "bench" (HELLO seen) or "tm" (a telemetry
// hello seen after askTelemetry()).
const RS = "\x1e";
class Link {
  constructor(on) { this.on = on; this.state = "idle"; this.port = null; this.buf = ""; this.hb = 0; this.closing = false; this.hello = null; this.started = false; this.kind = null; this.tmHello = null;
    if (Link.supported()) {
      navigator.serial.addEventListener("connect", e => { if (this.state === "lost") { this.port = e.target; this.open(); } });
      navigator.serial.addEventListener("disconnect", e => { if (this.port && e.target === this.port && this.state !== "idle") this.set("lost", "The Teensy disconnected. It reconnects on its own after a restart, an upload or when plugged back in."); });
    }
  }
  static supported() { return typeof navigator !== "undefined" && "serial" in navigator; }
  set(st, detail) { this.state = st; if (st !== "ready") this.started = false; this.on.status(st, detail); }
  async connect() {
    if (!Link.supported()) { this.set("unsupported"); return; }
    try {
      const known = await navigator.serial.getPorts();
      this.port = known.find(p => (p.getInfo ? p.getInfo() : {}).usbVendorId === 0x16C0) || await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x16C0 }] });
    } catch (e) { this.set("cancelled", e && e.message); return; }
    await this.open();
  }
  async open() {
    this.set("opening");
    try { await this.port.open({ baudRate: 115200 }); }
    catch (e) { if (!/already open/i.test(String(e && e.message))) { this.set("busy", e && e.message); return; } }
    try { await this.port.setSignals({ dataTerminalReady: true }); } catch (_) {}
    this.closing = false; this.buf = ""; this.hello = null; this.kind = null; this.tmHello = null;
    this.set("waiting");
    this.read();
    clearInterval(this.hb);
    this.hb = setInterval(() => { if (this.state === "ready" && this.kind === "bench") this.send("HB"); }, 200);
  }
  async read() {
    const port = this.port, dec = new TextDecoder();
    while (port && port.readable && !this.closing) {
      let r; try { r = port.readable.getReader(); } catch (_) { break; }
      try { for (;;) { const { value, done } = await r.read(); if (done) break; if (value) this.feed(dec.decode(value, { stream: true })); } }
      catch (_) { if (!this.closing) this.set("lost", "The connection to the Teensy dropped."); }
      finally { try { r.releaseLock(); } catch (_) {} }
      if (this.closing) break;
    }
  }
  feed(s) {
    for (const ch of s) {
      if (ch === "\n") { const l = this.buf.replace(/\r$/, ""); this.buf = ""; if (l.trim()) this.lineIn(l); }
      else { this.buf += ch; if (this.buf.length > 600) this.buf = ""; }
    }
  }
  lineIn(l) {
    if (/^HELLO ME2110-BENCH/.test(l)) {
      const first = this.state !== "ready" || this.kind !== "bench";
      this.hello = l; this.kind = "bench";
      if (first) this.set("ready"); else if (this.started) { this.started = false; this.on.status("ready", "restarted"); }
    } else if (l[0] === RS && l[1] === "H" && this.kind !== "bench") { this.tmHello = l; this.kind = "tm"; if (this.state !== "ready") this.set("ready"); }
    this.on.line(l);
  }
  askTelemetry(ms) { this.send(RS + "?H"); setTimeout(() => this.send(RS + "?S " + (ms || 50)), 150); }
  async send(cmd) {
    if (this.fakeSend) { this.fakeSend(cmd); return; }
    if (!this.port || !this.port.writable) return;
    let w = null;
    try { w = this.port.writable.getWriter(); await w.write(new TextEncoder().encode(cmd + "\n")); } catch (_) {}
    finally { if (w) try { w.releaseLock(); } catch (_) {} }
  }
  async disconnect() {
    clearInterval(this.hb);
    try { await this.send("MODE IDLE"); } catch (_) {}
    this.closing = true;
    try { await this.port.close(); } catch (_) {}
    this.set("idle");
  }
}
Link.sim = function (on, sim) {
  const L = new Link(on);
  L.fakeSend = cmd => sim.cmd(cmd);
  sim.out = line => L.lineIn(line);
  sim.lost = () => { if (L.state !== "idle") L.set("lost", "The simulated Teensy restarted."); };
  sim.back = () => { if (L.state === "lost") { L.kind = null; L.hello = null; L.set("waiting"); } };
  L.connect = async () => { L.kind = null; L.hello = null; L.set("waiting"); sim.attach(true); clearInterval(L.hb); L.hb = setInterval(() => { if (L.state === "ready" && L.kind === "bench") L.send("HB"); }, 200); };
  L.disconnect = async () => { clearInterval(L.hb); if (L.kind === "bench") sim.cmd("MODE IDLE"); sim.attach(false); L.set("idle"); };
  return L;
};
