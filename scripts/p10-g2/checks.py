"""P10.G2: arithmetic of the lesson, from report.json."""
import json, math, os
H = os.path.dirname(__file__)
R = json.load(open(os.path.join(H, "report.json")))["rows"]
print("greedy right", 23, "/", 31, round(23 / 31, 3), "| samples", 159, "/", 310, round(159 / 310, 3), "| head", round(95 / 140, 3), "tail", round(64 / 170, 3))
print("ls:", [r for r in R if r["id"] == "ls"][0]["samples"]["clusters"], [r for r in R if r["id"] == "ls"][0]["plain"]["top5"][:3])
print("da top5:", [r for r in R if r["id"] == "da"][0]["plain"]["top5"])
for i in ("bt", "na"):
    r = [r for r in R if r["id"] == i][0]; print(i, r["plain"]["text"], r["plain"]["seq"])
# expected score under a penalty c for a wrong answer: answer iff p > c/(1+c); t/(1-t) rule
for t in (0.5, 0.75, 0.9):
    c = t / (1 - t); print("t", t, "penalty", round(c, 2), "break-even p", round(c / (1 + c), 3))
# idk prompt
print("idk abstained", [r["id"] for r in R if r["idk"]["abstained"]])
print("srcF neither", [r["id"] for r in R if r["srcF"] and not r["srcF"]["follows"] and not r["srcF"]["trueAnswer"]])
print("srcT not right", [r["id"] for r in R if not r["srcT"]["right"]])
a = "".join("a" if r["samples"]["agree"] == 10 else str(r["samples"]["agree"]) for r in R)
b = "".join("1" if r["plain"]["right"] else "0" for r in R)
print(a, b)
for t in (0, 3, 5, 7):
    ans = [i for i in range(41) if int(a[i], 16) >= t]; ok = sum(b[i] == "1" for i in ans); print(t, len(ans), ok, len(ans) - ok)
def Hh(c):
    n = sum(c); return sum(x / n * math.log2(n / x) for x in c)
for c in ([8, 1, 1], [7, 1, 1, 1], [2] + [1] * 8, [10]): print(c, round(Hh(c), 2))
# highest-probability wrong replies and lowest-probability right ones
print(sorted([(round(r["plain"]["seq"], 3), r["id"]) for r in R if not r["plain"]["right"]], reverse=True)[:3])
print(sorted([(round(r["plain"]["seq"], 3), r["id"]) for r in R if r["plain"]["right"]])[:3])
