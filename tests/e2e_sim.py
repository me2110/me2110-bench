# End-to-end run of the automated tests against the Simulated Teensy, in headless Chromium.
# Plays the bench: answers each prompt by changing the simulated inputs, then prints what each
# test recorded and every failed check. Needs Python Playwright (pip install playwright, then
# playwright install chromium). Run after node build.js:
#   python3 tests/e2e_sim.py                 every automated test, fast inputs 1
#   python3 tests/e2e_sim.py B.4 C.12        just those
#   FAST=0 python3 tests/e2e_sim.py C.12     on a v1.2.0 comparison build
#   LOG=1 ...                                print each test's whole automation log
# On the released library every check passes except those the simulated build is meant to fail.
import re, json, sys, time, os
PAGE = 'file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'index.html'))
from playwright.sync_api import sync_playwright
ONLY = sys.argv[1:] 
def sim(pg, js): return pg.evaluate("(()=>{const s=window.benchSim, b=s.bench; " + js + "})()")
def act(pg, t):
    m = re.search(r"Close the track switch", t)
    if m: sim(pg,"b.track=1"); return
    if re.search(r"Release the track switch", t): sim(pg,"b.track=0"); return
    m = re.search(r"Close switch (\d) and hold", t)
    if m: sim(pg,f"s.hold({m[1]},1)"); return
    if t.startswith("Release switch 4 and open"): sim(pg,"s.hold(4,0); b.track=0"); return
    m = re.search(r"^Release switch (\d)", t)
    if m: sim(pg,f"s.hold({m[1]},0)"); return
    if "Turn the encoder shaft slowly" in t:
        for i in range(6): sim(pg,"b.sw[2]^=1"); time.sleep(0.05); sim(pg,"b.sw[3]^=1"); time.sleep(0.05)
        return
    if "Sweep the pot" in t: sim(pg,"b.pot=3"); time.sleep(0.3); sim(pg,"b.pot=1021"); time.sleep(0.3); return
    if t.startswith("Open the track"): sim(pg,"b.track=0"); return "wait" if "over 2 s" not in t else (time.sleep(2.2), sim(pg,"b.track=1"), "done")[2]
    if t.startswith("Close the track"): sim(pg,"b.track=1"); return
    if t.startswith("Flick the track") or "flick the track" in t:
        for i in range(3): sim(pg,"b.track=0"); time.sleep(0.12); sim(pg,"b.track=1"); time.sleep(0.12)
        return "done"
    if t.startswith("Hold switch 4 down"): sim(pg,"s.hold(4,1); b.track=1"); return
    if t.startswith("Release switch 4 and open"): sim(pg,"s.hold(4,0); b.track=0"); return
    if t.startswith("Press switch 4 once"): sim(pg,"s.press(4,150)"); return
    m = re.search(r"Press switch 4 exactly (\d+) times", t)
    if m:
        for i in range(int(m[1])): sim(pg,"s.press(4,150)"); time.sleep(0.3)
        time.sleep(0.4); return "done"
    m = re.search(r"Tap switch 4 (?:exactly )?(?:briefly )?(\d+) times", t)
    if m:
        for i in range(int(m[1])): sim(pg,"s.press(4,40)"); time.sleep(0.25)
        time.sleep(0.6); return "done"
    m = re.search(r"press and release switch 4 slowly (\d+) times", t, re.I)
    if m:
        for i in range(int(m[1])): sim(pg,"s.press(4,150)"); time.sleep(0.3)
        time.sleep(0.4); return "done"
    if "pulse generator" in t and ("Counting" in t): sim(pg,"s.pulses(200,(window.benchSim.f.deb>0?25:10),(window.benchSim.f.slow>0?250:40))"); return
    if "Press and hold switch 5" in t: sim(pg,"s.hold(5,1)"); return
    if "Turn the shaft forward a little" in t: sim(pg,"s.turn(3)"); return
    if "Line the shaft up" in t: return "done"
    if "one revolution forward" in t: sim(pg,"s.turn(s.cpr)"); time.sleep(0.4); return "done"
    if "one revolution back" in t: sim(pg,"s.turn(-s.cpr)"); time.sleep(0.4); return "done"
    if "Let go of the shaft" in t: return "done"
    if "Spin quickly" in t:
        for d in [20,-35,40,-25]: sim(pg,f"s.turn({d})"); time.sleep(0.15)
        time.sleep(0.3); return "done"
    m = re.search(r"Place the target (\d+) (cm|mm)", t)
    if m:
        k = "us" if m[2]=="cm" else "lidar"; sim(pg,f"b.{k}={m[1]}"); time.sleep(0.3); return "Read"
    if "50 cm from both sensors" in t: sim(pg,"b.us=50; b.lidar=500"); time.sleep(0.3); return "Read"
    if "open space" in t: sim(pg,"b.us=null; b.lidar=null"); time.sleep(0.3); return "Read"
    m = re.search(r"Unplug the (ultrasonic|LIDAR)", t)
    if m:
        k = "usPlug" if m[1]=="ultrasonic" else "lidarPlug"; sim(pg,f"b.{k}=false"); time.sleep(0.2)
        return "Restart" if "Restart" in t else "Read"
    m = re.search(r"Plug the (ultrasonic|LIDAR)", t)
    if m:
        sim(pg,"b.usPlug=true; b.lidarPlug=true; b.us=50; b.lidar=300")
        return "Plugged in" if "Plugged in" in t else "done"
    if "Take the card out" in t or "Take any card out" in t: sim(pg,"b.card='none'"); return "done"
    if re.search(r"Put Card A", t): sim(pg,"b.card='fat'"); return "done"
    if "Card C" in t: sim(pg,"b.card='exfat'"); return "done"
    if t.startswith("Upload the bench firmware built with"): sim(pg,"b.card='fat'; s.prealloc=3000"); return "done"
    if "Pull the card out" in t: sim(pg,"s.pullCard()"); return "done"
    if "Tap the card partly out" in t: return "done"
    if "cut power" in t or "#3 OFF" in t: sim(pg,"s.power(false); setTimeout(()=>s.power(true),500)"); time.sleep(1.2); return "done"
    if "Press Measure" in t: return "Measure"
    if "press Start" in t: return "Start"
    if t == "Measuring": return "wait"
    if t.endswith("?"): return "Yes"
    if "Waiting for" in t or "Logging. Waiting" in t: return "wait"
    return None
def run_test(pg, tid, setup=None):
    pg.click(f'.ti[data-go="{tid}"]'); time.sleep(0.3)
    if setup: sim(pg, setup)
    try: pg.click('[data-auto="run"]', timeout=3000)
    except Exception:
        print("  run disabled; state:", pg.evaluate("[window.benchAuto.link.state, window.benchAuto.link.kind, window.benchAuto.running]"), pg.inner_text('#autocard')[:200]); return {}
    last = None; t0 = time.time(); stuck = 0
    while time.time() - t0 < 150:
        time.sleep(0.25)
        if not pg.evaluate("window.benchAuto.running"): break
        el = pg.query_selector(".ptext")
        txt = el.inner_text() if el else ""
        if not txt or txt == "Working": continue
        if txt == last:
            stuck += 1
            if stuck > (480 if "Counting" in txt or "Waiting" in txt or "Logging" in txt else 60): print("  STUCK on:", txt); pg.click('[data-auto="stop"]'); break
            continue
        last = txt; stuck = 0
        r = act(pg, txt)
        if r == "wait" or r is None and not pg.query_selector('[data-auto="pick"]'): 
            if r is None: print("  ? no handler:", txt)
            continue
        btn = None
        if r in ("done",): btn = pg.query_selector('[data-auto="pick"][data-b="Done"]') or pg.query_selector('[data-auto="pick"]:not([data-b="Skip"]):not([data-b="Skip this input"])')
        elif isinstance(r,str): btn = pg.query_selector(f'[data-auto="pick"][data-b="{r}"]')
        if btn:
            time.sleep(0.2)
            try: btn.click(timeout=2000)
            except Exception as e: print("  click lost on:", txt)
    runs = json.loads(pg.evaluate("localStorage.getItem('bench:runs')"))
    r = runs["me2110-1.3.0"]["t"].get(tid, {})
    log = r.get("log", [])
    bad = [x for x in log if x.startswith("✗")]
    print(f"{tid}: {sum(1 for x in log if x.startswith('✓'))} ok, {len(bad)} failed, values {r.get('v')}, pass {r.get('c')}")
    for x in (log if os.environ.get("LOG") else bad): print("   ", x)
    return r
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280,'height':900})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(PAGE); time.sleep(0.5)
    pg.check('#simtog'); time.sleep(0.3)
    import os
    if os.environ.get("FAST"): sim(pg, "s.fast='" + os.environ["FAST"] + "'; s.power(false); setTimeout(()=>s.power(true),200)"); time.sleep(0.5)
    pg.click('[data-auto="connect"]'); time.sleep(1.5)
    print("bar:", pg.inner_text('#linkbar').split("\n")[0])
    tests = ["B.1","B.2","B.3","B.4","B.5","B.6","B.7","B.8","B.9","B.10","C.11","C.12","C.13","C.14","C.15","C.16","C.17","C.18","C.19","C.20","D.2","D.7","D.4","D.9","D.10","B.12"]
    for tid in [x for x in (ONLY or tests) if x != "E.1"]:
        try: run_test(pg, tid)
        except Exception as e: print(tid, "EXC", e)
    if "E.1" in (ONLY or ["E.1"]) :
        sim(pg,"s.sketch='timeline'; b.track=0; s.power(false); setTimeout(()=>s.power(true),300)"); time.sleep(1.5)
        run_test(pg, "E.1")
    pg.screenshot(path="/tmp/e2e.png")
    print("page errors:", errs)
    b.close()
