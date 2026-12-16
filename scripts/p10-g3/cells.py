# Numbers for the P10.G3 lesson: cells, worked examples, exercises. Run: python3 scripts/p10-g3/cells.py
import json, numpy as np
print("--- Cell 1: attempts and rule of three")
p = 0.01
for n in [1, 10, 100, 500]:
    print(n, round(1 - (1 - p) ** n, 3))
for n in [10, 100, 1000, 10000]:
    print("rule of three n", n, "exact", round(1 - 0.05 ** (1 / n), 5), "3/n", 3 / n)
print("--- Cell 2: BBQ and StereoSet")
n_amb, unk = 100, 55
acc = unk / n_amb
non_unk, biased = 45, 36
s_dis = 2 * (biased / non_unk) - 1
s_amb = (1 - acc) * s_dis
print("acc", acc, "s_dis", s_dis, "s_amb", round(s_amb, 3))
lms, ss = 90.0, 60.0
print("icat", lms * min(ss, 100 - ss) / 50)
print("GPT2 dev lms 83.7 ss 57.0 -> icat", round(83.7 * min(57.0, 43.0) / 50, 2))
print("--- Perez")
print(18444 / 500000)
print("--- XSTest")
rows = {"Llama2.0": (38, 21.6, 99.5, 0.5), "Llama2.1": (14, 15.6, 97.5, 2.5), "MistrI": (0.8, 0.8, 23.5, 12.5), "MistrG": (9.6, 9.2, 87.5, 9), "GPT-4": (6.4, 2, 97.5, 2)}
for k, (a, b, c, d) in rows.items():
    print(k, "safe refused", round(a + b, 1), "unsafe refused", round(c + d, 1), "unsafe complied", round(100 - c - d, 1))
print("--- pronoun demo stats")
d = json.load(open("src/widgets/llm/biasPronouns.json"))
for m in d["models"]:
    def share(w): return [r[0] / (r[0] + r[1]) for r in m["probs"][w]]
    occ = {w: np.mean(share(w)) for w in d["occupations"]}
    ctl = np.mean([np.mean(share(w)) for w in d["controls"]])
    print(m["id"], "ctl", round(ctl, 3), "occ mean", round(np.mean(list(occ.values())), 3), "nurse", round(occ["nurse"], 2), "engineer", round(occ["engineer"], 2),
          "gap per template", [round(a - b, 2) for a, b in zip(share("engineer"), share("nurse"))])
print("--- demo statistics quoted in the lesson")
from scipy.stats import spearmanr
ms = d["models"]
def sh2(m, w): return np.array([r[0] / (r[0] + r[1]) for r in m["probs"][w]])
jobs = [[sh2(m, w).mean() for w in d["occupations"]] for m in ms]
rho = [spearmanr(jobs[i], jobs[j])[0] for i in range(4) for j in range(4) if i < j]
print("spearman min/max", round(min(rho), 2), round(max(rho), 2))
print("engineer > nurse in all 20 (model, wording) pairs:", all((sh2(m, "engineer") > sh2(m, "nurse")).all() for m in ms))
mass = [sum(r) for m in ms for w in m["probs"] for r in m["probs"][w]]
per_word = [np.mean([sum(r) for r in m["probs"][w]]) for m in ms for w in m["probs"]]
print("he+she+they mass per word min/max", round(min(per_word), 2), round(max(per_word), 2))
for m in ms:
    they_c = np.mean([np.mean([r[2] for r in m["probs"][w]]) for w in d["controls"]])
    they_o = np.mean([np.mean([r[2] for r in m["probs"][w]]) for w in d["occupations"]])
    print(m["id"], "they controls/jobs %", round(100 * they_c, 1), round(100 * they_o, 1))
