// Driver board wiring diagrams, drawn from the ME2110 driver board connector map. One drawing of
// the board, with any set of connectors highlighted and the device on each used pin. Pin order
// matches the board silkscreen. board(spec) returns { label, wide, nar } for DIAGRAMS: the wide
// drawing shows the board, the narrow one (phones) lists each connection as a pin-to-device run.
// All text here is fixed in the template, never taken from protocol files.
const BOARD = (() => {
  const L = [["9", "#9 US", ["3.3V", "TRIG", "ECHO", "GND"]], ["10", "#10 IR", ["3.3V", "GND", "IRDAT"]], ["11", "#11 A0/A1", ["A0", "GND", "A1"]], ["12", "#12 POT", ["GND", "A2", "3.3V"]], ["13", "#13 LIDAR", ["3.3V", "SDA", "SCL"]]];
  const R = [["6", "#6 Outputs", ["DO1+ 12V", "DO1-", "DO2+ 12V", "DO2-", "DO3+ 12V", "DO3-", "DO4+ 12V", "DO4-"], 18], ["7", "#7 Encoder", ["GND", "ENCB", "ENCA", "3.3V"], 22], ["8", "#8 SPI", ["SCK1", "MOSI1", "MISO1", "CS1"], 22]];
  const pins = {};   // id -> [{name, x, y}]
  const names = {};
  let y = 178;
  for (const [id, n, p] of L) { names[id] = n; pins[id] = p.map((nm, i) => ({ nm, x: 254, y: y + i * 18 })); y += (p.length - 1) * 18 + 30; }
  y = 168;
  for (const [id, n, p, pitch] of R) { names[id] = n; pins[id] = p.map((nm, i) => ({ nm, x: 726, y: y + i * pitch })); y += (p.length - 1) * pitch + 30; }
  names["4a"] = "#4 M1"; pins["4a"] = [{ nm: "M1", x: 330, y: 124 }, { nm: "M1", x: 348, y: 124 }];
  names["4b"] = "#4 M2"; pins["4b"] = [{ nm: "M2", x: 400, y: 124 }, { nm: "M2", x: 418, y: 124 }];
  names["1"] = "#1 12V"; pins["1"] = [{ nm: "12V", x: 470, y: 124 }];
  names["2"] = "#2 12V"; pins["2"] = [{ nm: "-", x: 628, y: 124 }, { nm: "+", x: 646, y: 124 }];
  names["0"] = "#0 Track"; pins["0"] = [{ nm: "GND", x: 400, y: 576 }, { nm: "D37", x: 418, y: 576 }];
  return { L, R, pins, names };
})();
const role = nm => /GND|^-$|-$/.test(nm) && !/\+/.test(nm) ? "gnd" : /3\.3V|12V|^\+$|\+/.test(nm) ? "pwr" : "sig";
const SIDE = id => ["9", "10", "11", "12", "13"].includes(id) ? "L" : ["6", "7", "8"].includes(id) ? "R" : ["0"].includes(id) ? "B" : "T";
function board(spec) {
  const on = spec.on || {}, P = BOARD.pins, N = BOARD.names, t = (x, y, s, c, a) => `<text class="${c || "s"}" x="${x}" y="${y}"${a ? ` text-anchor="${a}"` : ""}>${esc(s)}</text>`;
  let g = "", wires = "", dev = "", lab = "";
  // board, Teensy, SD slot, switches
  g += `<rect class="bd" x="280" y="150" width="420" height="400" rx="14"/>`;
  g += `<rect class="ch" x="470" y="236" width="60" height="282" rx="5"/>${t(500, 384, "Teensy", "s bdtxt", "middle")}${t(500, 400, "4.1", "s bdtxt", "middle")}`;
  g += `<rect class="${spec.sd ? "cn on" : "cn"}" x="482" y="226" width="36" height="12" rx="2"/>${t(500, 218, "SD card slot", spec.sd ? "t bdtxt" : "s bdtxt", "middle")}`;
  g += `<rect class="${spec.sw3 ? "cn on" : "cn"}" x="524" y="128" width="44" height="22" rx="4"/>${t(546, 194, spec.sw3 ? "#3 " + spec.sw3 : "#3", spec.sw3 ? "t bdtxt" : "s bdtxt", "middle")}`;
  g += `<rect class="${spec.sw5 ? "cn on" : "cn"}" x="560" y="550" width="28" height="20" rx="4"/>${t(574, 542, "#5", spec.sw5 ? "t bdtxt" : "s bdtxt", "middle")}`;
  if (spec.sw5) lab += t(598, 566, "#5 at " + (spec.sw5 === "USB" ? "USB POWER (PROGRAM)" : "EXT POWER (AUTONOMOUS RUN)"), "t");
  // USB
  if (spec.usb === "pc") { wires += `<path class="w-usb" d="M500 518 V 570 C 500 596, 520 600, 520 606"/>`; dev += `<rect class="dev" x="455" y="606" width="170" height="32" rx="6"/>${t(540, 627, "Computer, USB data", "t", "middle")}`; }
  if (spec.usb === "off") { wires += `<path class="w-usb off" d="M500 518 V 590"/>`; lab += t(512, 600, "USB unplugged", "t"); }
  // connectors
  for (const id of Object.keys(P)) {
    const ps = P[id], side = SIDE(id), hl = !!on[id];
    const xs = ps.map(p => p.x), ys = ps.map(p => p.y);
    if (side === "L") g += `<rect class="cn${hl ? " on" : ""}" x="256" y="${Math.min(...ys) - 10}" width="24" height="${Math.max(...ys) - Math.min(...ys) + 20}" rx="3"/>`;
    if (side === "R") g += `<rect class="cn${hl ? " on" : ""}" x="700" y="${Math.min(...ys) - 11}" width="24" height="${Math.max(...ys) - Math.min(...ys) + 22}" rx="3"/>`;
    if (side === "T") g += `<rect class="cn${hl ? " on" : ""}" x="${Math.min(...xs) - 10}" y="126" width="${Math.max(...xs) - Math.min(...xs) + 20}" height="24" rx="3"/>`;
    if (side === "B") g += `<rect class="cn${hl ? " on" : ""}" x="${Math.min(...xs) - 10}" y="550" width="${Math.max(...xs) - Math.min(...xs) + 20}" height="24" rx="3"/>`;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2, cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    // connector name
    if (side === "L") g += t(hl ? 330 : 286, cy + 4, N[id], hl ? "t bdtxt" : "s bdtxt");
    if (side === "R") g += t(hl ? 612 : 694, cy + 4, N[id], hl ? "t bdtxt" : "s bdtxt", "end");
    if (side === "T") g += id === "2" ? t(620, 172, N[id], hl ? "t bdtxt" : "s bdtxt", "end") : t(cx, 172, N[id], hl ? "t bdtxt" : "s bdtxt", "middle");
    if (side === "B") g += t(cx - 14, 526, N[id], hl ? "t bdtxt" : "s bdtxt", "end");
    if (!hl) continue;
    // pin labels inside the board
    for (const p of ps) {
      if (side === "L") g += t(286, p.y + 4, p.nm, "s bdtxt");
      if (side === "R") g += t(694, p.y + 4, p.nm, "s bdtxt", "end");
      if (side === "B") g += p === ps[0] ? t(p.x - 6, 544, p.nm, "s bdtxt", "end") : t(p.x + 6, 544, p.nm, "s bdtxt");
    }
    // devices
    for (const d of on[id]) {
      const used = Object.keys(d.p).map(k => ps.find(p => p.nm === k && !p.taken) || ps.find(p => p.nm === k)).filter(Boolean);
      used.forEach(p => { p.taken = true; });
      const uy = used.map(p => p.y), ux = used.map(p => p.x);
      if (side === "L" || side === "R") {
        const top = Math.min(...uy) - 8, h = Math.max(...uy) - Math.min(...uy) + 16;
        const bx = side === "L" ? 30 : 760, bw = 200;
        dev += `<rect class="dev" x="${bx}" y="${top}" width="${bw}" height="${h}" rx="5"/>`;
        dev += t(side === "L" ? bx + 8 : bx + bw - 8, Math.min(...uy) + 4, d.n, "t", side === "L" ? null : "end");
        for (const p of used) {
          const k = Object.keys(d.p).find(k => k === p.nm), lbl = d.p[k];
          wires += `<path class="w-${role(p.nm)}" d="M${p.x} ${p.y} H ${side === "L" ? bx + bw : bx}"/><circle class="pin" cx="${p.x}" cy="${p.y}" r="4.5"/>`;
          if (lbl) dev += t(side === "L" ? bx + bw - 8 : bx + 8, p.y + 4, lbl, "s", side === "L" ? "end" : null);
        }
      } else {
        const up = side === "T", cxu = (Math.min(...ux) + Math.max(...ux)) / 2;
        const bw = d.box ? d.box[1] : Math.max(Math.max(...ux) - Math.min(...ux) + 40, d.n.length * 7 + 18), bx = d.box ? d.box[0] : cxu - bw / 2;
        const tall = d.box || d.join, by = up ? 44 : 606, bh = tall ? 42 : 32;
        if (!d.join) dev += `<rect class="dev" x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6"/>${t(bx + bw / 2, by + (tall ? 16 : 21), d.n, "t", "middle")}`;
        for (const p of used) {
          wires += `<path class="w-${role(p.nm)}" d="M${p.x} ${p.y} V ${up ? by + bh : by}"/><circle class="pin" cx="${p.x}" cy="${p.y}" r="4.5"/>`;
          if (tall && d.p[p.nm]) dev += t(p.x, by + 35, d.p[p.nm], "s", "middle");
        }
      }
    }
    ps.forEach(p => { delete p.taken; });
  }
  // Crop to what this drawing uses: no empty margin where no device is drawn.
  const ids = Object.keys(on), has = sd => ids.some(id => SIDE(id) === sd);
  const x0 = has("L") ? 20 : 226, x1 = has("R") ? 975 : spec.sw5 ? 790 : 740;
  const y0 = has("T") ? 34 : 98, y1 = has("B") || spec.usb === "pc" ? 648 : spec.usb === "off" ? 612 : 590;
  const wide = `<svg class="wide" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" role="img" aria-hidden="true">${g}${wires}${dev}${lab}</svg>`;
  // narrow: each connection as a run from the board pin to the device
  let ny = 30, n = "";
  const rowsFor = id => on[id].flatMap(d => Object.entries(d.p).map(([pin, lbl]) => ({ pin, dev: d.n + (lbl ? ": " + lbl : "") })));
  for (const id of ["0", "4a", "4b", "6", "7", "8", "9", "11", "12", "13", "1", "2"]) {
    if (!on[id]) continue;
    n += t(20, ny, N[id] + " connector", "h"); ny += 14;
    for (const r of rowsFor(id)) {
      ny += 24;
      n += `<path class="w-${role(r.pin)}" d="M 30 ${ny - 4} H 120"/><circle class="pin" cx="30" cy="${ny - 4}" r="5"/>`;
      n += t(42, ny - 9, r.pin, "s") + t(128, ny, r.dev, "t");
    }
    ny += 30;
  }
  const extra = [];
  if (spec.usb === "pc") extra.push("USB: Teensy to the computer, data only");
  if (spec.usb === "off") extra.push("USB: unplugged");
  if (spec.sw5) extra.push("#5 at " + (spec.sw5 === "USB" ? "USB POWER (PROGRAM)" : "EXT POWER"));
  if (spec.sw3) extra.push("#3 " + spec.sw3);
  if (spec.sd) extra.push("SD card slot: end of the Teensy away from USB");
  if (extra.length) { n += t(20, ny, "Power and USB", "h"); ny += 8; for (const e of extra) { ny += 24; n += t(30, ny, e, "t"); } ny += 20; }
  const nar = `<svg class="nar" viewBox="0 0 360 ${ny}" role="img" aria-hidden="true">${n}</svg>`;
  const label = Object.keys(on).map(id => N[id] + ": " + rowsFor(id).map(r => r.pin + " to " + r.dev).join(", ")).join(". ") + (extra.length ? ". " + extra.join(". ") : "") + ".";
  return { label, wide, nar };
}
const SW = (n, pin) => ({ n: "Switch " + n, p: { [pin]: "leg 1" } });   // #11 switches; leg 2 to #11 GND
const DEV = {
  track: { "0": [{ n: "Track switch", p: { GND: "", D37: "" } }] },
  motors: { "4a": [{ n: "Motor 1", p: { M1: "" } }], "4b": [{ n: "Motor 2", p: { M2: "" } }] },
  loads: { "6": [1, 2, 3, 4].map(i => ({ n: `Load ${i}, 12 V`, p: { [`DO${i}+ 12V`]: "+", [`DO${i}-`]: "-" } })) },
  encoder: { "7": [{ n: "Encoder", p: { GND: "GND", ENCB: "B", ENCA: "A" } }] },   // the course encoder takes no VCC
  spi: { "8": [4, 5, 6, 7].map((n, i) => ({ n: "Switch " + n, p: { [["SCK1", "MOSI1", "MISO1", "CS1"][i]]: "other leg: #7 GND" } })) },
  a01: { "11": [SW(8, "A0"), { n: "Switches 8, 9", p: { GND: "leg 2" } }, SW(9, "A1")] },
  pot: { "12": [{ n: "Potentiometer", p: { GND: "end", A2: "wiper", "3.3V": "end" } }] },
  us: { "9": [{ n: "Ultrasonic", p: { "3.3V": "VCC", TRIG: "Trig", ECHO: "Echo", GND: "Gnd" } }] },
  lidar: { "13": [{ n: "LIDAR VL53L0X", p: { "3.3V": "VIN", SDA: "SDA", SCL: "SCL" } }] },
  lidarGnd: { "11": [{ n: "LIDAR ground wire", p: { GND: "GND" } }] },   // any ground works; #11 GND is the usual one
  a01Lidar: { "11": [SW(8, "A0"), { n: "Sw 8, 9 legs; LIDAR", p: { GND: "GND" } }, SW(9, "A1")] },
  // The board, Teensy included, runs from #2. The Teensy's USB power trace is cut: USB is data only.
  supply: { "2": [{ n: "12 V DC supply", box: [562, 150], p: { "-": "-", "+": "+" } }] }
};
const merge = (...a) => Object.assign({}, ...a);
Object.assign(DIAGRAMS, {
  bench: board({ on: merge(DEV.track, DEV.motors, DEV.loads, DEV.encoder, DEV.spi, DEV.a01Lidar, DEV.pot, DEV.us, DEV.lidar, DEV.supply), usb: "pc", sw3: "ON" }),
  usb: board({ on: merge(DEV.supply), usb: "pc", sw3: "ON", sd: true }),
  power12: board({ on: merge(DEV.supply), sw3: "ON", usb: "off", sd: true }),
  inputs: board({ on: merge(DEV.track, DEV.encoder, DEV.spi, DEV.a01, DEV.pot) }),
  outputs: board({ on: merge(DEV.track, DEV.motors, DEV.loads, DEV.supply), usb: "pc", sw3: "ON" }),
  sensors: board({ on: merge(DEV.us, DEV.lidar, DEV.lidarGnd) })
});
