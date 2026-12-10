"""Six development tasks used to fix the prompt wording before the run (not in the 28 tasks)."""
import agent

D = [("What is 52 * 14?", 728), ("What is the price per kg of apples?", 2.0),
     ("Where do the plums come from?", "Orrel"), ("How many miles are 8 km?", 4.971),
     ("How much do 5 kg of apples cost, in euros?", 10.0), ("How many grams are 3.5 kg?", 3500)]

if __name__ == "__main__":
    gen, rev = agent.make_generator()
    for q, a in D:
        r = agent.run_task(gen, {"question": q})
        print("==", q, "| gold", a)
        for s in r["steps"]:
            print("  ", repr(s["kept"][:200]), "->", s.get("observation") or s.get("final"))
