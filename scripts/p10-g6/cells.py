"""P10.G6: every number of the energy estimator and the lesson text, from cited inputs.
Run: python3 scripts/p10-g6/cells.py"""
LB_PER_KG = 2.2046226218

def run(name, hours, watts, pue, ci):
    e_acc = hours * watts / 1e6          # MWh at the accelerators
    e_fac = e_acc * pue                  # MWh at the facility
    t = e_fac * ci                       # kg/kWh == t/MWh
    print(f"{name:34s} acc {e_acc:10.1f} MWh  fac {e_fac:10.1f} MWh  CO2e {t:9.2f} t")
    return e_acc, e_fac, t

print("== NAS ladder (Strubell 2019 vs Patterson 2021)")
# Strubell Table 3: P100x8, 1515.43 W, 274,120 h, PUE 1.58, 0.954 lb/kWh
print("Strubell W per P100:", 1515.43 / 8)
h_s = 274120 * 8
a = run("A Strubell as published", h_s, 1515.43 / 8, 1.58, 0.954 / LB_PER_KG)
print("  published kWh*PUE 656,347 ; CO2e 626,155 lb ->", 626155 / LB_PER_KG / 1000, "t")
print("  recompute lbs:", 1515.43 / 1000 * 274120 * 1.58 * 0.954)
# Patterson App C: 1 P100, 979e6 steps x 0.00012 h/step, 0.2855296 lb per chip-hour (189 W)
h_b = 979e6 * 0.00012
print("proxy P100 hours", h_b, " lbs", h_b * 0.2855296, " t", h_b * 0.2855296 / LB_PER_KG / 1000)
b = run("B proxy task, P100 (189 W)", h_b, 189, 1.58, 0.954 / LB_PER_KG)
print("  ratio A/B lbs: ", 626155 / 33544)
# Patterson App D: 200 TPUv2 x 6.8 d, 208 W, PUE 1.10, 0.431
h_c = 6.8 * 24 * 200
c = run("C actual: TPUv2, Georgia", h_c, 208, 1.10, 0.431)
print("  ratio A/C (284 t / 3.2 t):", 284 / 3.2, "; with computed:", a[2] / c[2])
print("  hours ratio A/C:", h_s / h_c, " power", (1515.43/8)/208)
print("  PUE ratio", 1.58/1.10, " CI ratio", (0.954/LB_PER_KG)/0.431)
print("  product of ratios hours*power*PUE*CI:", (h_s/h_c)*((1515.43/8)/208)*(1.58/1.10)*(0.954/LB_PER_KG/0.431))

print("== GPT-3 (Patterson Table 4)")
g = run("GPT-3", 10000 * 14.8 * 24, 330, 1.10, 0.429)
print("  published 1,287 MWh / 552.1 t")

print("== BLOOM (Luccioni 2023)")
bl = run("BLOOM dynamic, PUE 1", 1082990, 400, 1.0, 0.057)
print("  published 433,196 kWh, 24.69 t; table 4 with PUE 1.2:", 433 * 1.2 * 0.057)
print("  total 50.5 = ", 11.2 + 24.69 + 14.6, " shares", 11.2/50.5, 24.69/50.5, 14.6/50.5)
print("  idle energy 256,646 kWh x 0.057 =", 256646 * 0.057 / 1000, "t")
print("  at 0.394 (us-central1) same dynamic energy:", 433.196 * 0.394)
print("  at 0.429:", 433.196 * 0.429, " ratio 0.429/0.057", 0.429/0.057)

print("== Llama model cards (power already 'adjusted for PUE'; PUE set to 1)")
for n, h, w, t in [("Llama 2 7B", 184320, 400, 31.22), ("Llama 2 70B", 1720320, 400, 291.42), ("Llama 3 8B?", 0, 0, 0)]:
    if h:
        e = h * w / 1e6
        print(n, "energy", e, "MWh; implied CI", t / e)
for n, h, t in [("3.1 8B", 1.46e6, 420), ("3.1 70B", 7.0e6, 2040), ("3.1 405B", 30.84e6, 8930), ("3.1 total", 39.3e6, 11390)]:
    e = h * 700 / 1e6
    print("Llama", n, "energy", round(e, 1), "MWh; implied CI", round(t / e, 4))
print("  3.1 sum of three:", 420 + 2040 + 8930, " hours", 1.46 + 7.0 + 30.84)

print("== OLMo 7B (Groeneveld 2024, Appendix B, Table 6)")
print("  energy before PUE: 104 + 135 =", 104 + 135)
print("  A100-40GB in Australia:", 104 * 1.1 * 0.610)
print("  LUMI at 0.024:", 135 * 1.1 * 0.024, "(paper footnote 3.54)")
print("  total with LUMI at 0.0:", 104 * 1.1 * 0.610, " ; ratio 69.78/3.54", 69.78/3.54)
print("  facility energy", 239 * 1.1)

print("== Luccioni 2024 / break-even")
for n, tr, ft, inf, pub in [("7B", 51686, 7571, 1.0e-4, 592570000), ("560M", 10505, 543, 5.4e-5, 204592592)]:
    print(n, (tr + ft) / inf, pub)
print("  1000 inferences text gen 0.047 kWh -> per query Wh:", 0.047 / 1000 * 1000)
print("  0.047 kWh / 0.022 kWh smartphone charge:", 0.047 / 0.022)
print("  image gen 2.907 / text gen 0.047 =", 2.907 / 0.047)
print("  BLOOM 18-day API: 230,768 requests; 16 GPUs; 1664 W mean")
print("  1664 W x 24 h =", 1664 * 24 / 1000, "kWh/day; 19 kg/day / 0.394 =", 19 / 0.394, "kWh/day")

print("== IEA")
print("  945/415 =", 945 / 415)
print("  415 TWh at 0.4 t/MWh (illustration only):", 415e6 * 0.4 / 1e6, "Mt")

print("== GPT-3 vs flight")
print("  552.1/180 =", 552.1 / 180)
print("== NAS 8930 vs.. 405B at PUE?  Llama 3.1 405B location 8930 vs 0 market")
