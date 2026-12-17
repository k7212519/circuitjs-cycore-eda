"""Run against gradle makeSite output served at http://127.0.0.1:8766."""
from playwright.sync_api import sync_playwright

CD4017 = """4017 320 192 448 192 2 0 false false
R 320 192 272 192 0 0 40 5 0 0 0.5
418 320 224 272 224 0 1 40 5 0 0 0.5 clk
g 320 288 272 288 0 0
g 320 320 272 320 0 0
"""
CD4026 = """4026 320 192 432 192 0 0 false false false true
R 448 192 496 192 0 0 40 5 0 0 0.5
418 320 192 272 192 0 1 40 5 0 0 0.5 clk
g 320 256 272 256 0 0
R 320 224 272 224 0 0 40 5 0 0 0.5
g 320 384 272 384 0 0
"""


def check(page, chip, reset_connection, steps):
    # Sample every accepted step, so even a single spurious count is visible.
    page.evaluate("""([net, steps]) => {
        const sim = CircuitJS1;
        sim.setSimRunning(false);
        sim.importCircuit(net, false);
        const chip = sim.getElements()[0];
        window.samples = [];
        sim.ontimestep = () => {
            samples.push(Array.from({length: 16}, (_, pin) => chip.getVoltage(pin) > 2.5));
            if (samples.length === steps.length) {
                sim.ontimestep = null;
                return;
            }
            const [clock, reset] = steps[samples.length];
            sim.setExtVoltage('clk', 5 * clock);
            sim.setExtVoltage('rst', 5 * reset);
        };
        sim.setSimRunning(true);
    }""", ["$ 1 0.000005 10.20027730826997 50 5 50 5e-11\n" + chip + reset_connection + "\n", steps])
    page.wait_for_function("() => !CircuitJS1.isRunning() || !CircuitJS1.ontimestep", timeout=5000)
    assert page.evaluate("CircuitJS1.isRunning()"), f"simulation stopped with {reset_connection}"
    samples = page.evaluate("samples")
    assert len(samples) == len(steps)
    if chip == CD4026:
        info = page.evaluate("CircuitJS1.getElements()[0].getInfo()")
        assert info[4] == ("RST = 高" if samples[-1][14] else "RST = 低"), info
    for pins, (clock, reset, count) in zip(samples, steps):
        context = (chip[:4], reset_connection, clock, reset, count, pins)
        if chip == CD4017:
            assert pins[6:] == [n == count for n in range(10)], context
            assert pins[2] == (count < 5), context
        else:
            assert pins[4] == (count < 5), context
            assert pins[13] == (count != 2), context
            lit = ["abcdef", "bc", "abdeg", "abcdg", "bcfg",
                   "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"][count]
            assert [pins[i] for i in (9, 11, 12, 8, 10, 5, 6)] == [s in lit for s in "abcdefg"], context


def pulses(modulus):
    return [(0, 0, 0)] + [(clk, 0, n % modulus) for n in range(1, 2 * modulus + 2) for clk in (1, 0)]


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(service_workers="block")
    page.add_init_script("sessionStorage.setItem('offline_mode', 'true')")
    page.goto("http://127.0.0.1:8766/circuit/circuitjs.html?running=false")
    page.wait_for_load_state("networkidle")
    page.wait_for_function("!!window.CircuitJS1")
    for q in range(1, 10):
        check(page, CD4017, f"w 448 {192 + 32*q} 320 352 0", pulses(q))
    check(page, CD4017, "g 320 352 272 352 0 0", pulses(10))
    check(page, CD4026, "g 320 288 272 288 0 0", pulses(10))
    # Segment g first rises at 2, then goes low as reset restores 0.
    check(page, CD4026, "w 448 416 320 288 0", pulses(2))
    # Assert asynchronously, hold through a clock, release with CLK high,
    # then assert simultaneously with another rising clock.
    for chip, y in [(CD4017, 352), (CD4026, 288)]:
        check(page, chip, f"418 320 {y} 272 {y} 0 1 40 5 0 0 0.5 rst", [
            (0, 0, 0), (1, 0, 1), (1, 1, 0), (0, 1, 0), (1, 1, 0),
            (1, 0, 0), (0, 0, 0), (1, 0, 1), (0, 0, 1), (1, 1, 0),
        ])
    browser.close()
    print("CD4017 and CD4026 reset checks passed")
