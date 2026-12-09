# Test items, example pools and prompt builder for the P10.E1 playground.
# All texts are written by the lesson author (original, no outside source).

# ---------------- arithmetic ----------------
MATH_TEST = [
    ("A shop has 12 pens. It sells 5 and then gets 8 more. How many pens does it have?", 15),
    ("Tom reads 6 pages a day for 4 days. Then he reads 3 more pages. How many pages did he read?", 27),
    ("There are 3 boxes with 7 eggs in each box. 4 eggs break. How many eggs are left?", 17),
    ("Ana has 20 stickers. She gives 6 to Ben and 4 to Cy. How many stickers does she have left?", 10),
    ("A bus has 15 people. At the first stop 9 get on. At the second stop 7 get off. How many people are on the bus?", 17),
    ("Lena buys 4 apples at 3 coins each and a pear for 5 coins. How many coins does she spend?", 17),
    ("A farmer has 9 cows and 14 sheep. He sells 10 animals. How many animals does he have left?", 13),
    ("Max has 5 bags with 6 marbles in each bag. He loses 9 marbles. How many marbles does he have?", 21),
    ("A class of 18 children is split into groups of 3. Then 2 more groups join. How many groups are there?", 8),
    ("Rita saves 7 coins a week for 5 weeks and then spends 12 coins. How many coins does she have?", 23),
    ("A train has 8 cars with 10 seats in each car. 25 seats are broken. How many seats work?", 55),
    ("Sam is 4 years older than Zoe. Zoe is 9 years old. How old will Sam be in 3 years?", 16),
]
# (question, direct answer text, worked steps text)
MATH_SHOTS = [
    ("A baker makes 6 rolls and then 9 more. She sells 7. How many rolls are left?",
     "8", "6 + 9 = 15. 15 - 7 = 8. The answer is 8."),
    ("There are 4 shelves with 5 books on each shelf. 3 books are borrowed. How many books are left?",
     "17", "4 * 5 = 20. 20 - 3 = 17. The answer is 17."),
    ("Kim had 30 coins, spent 12 and then found 5. How many coins does Kim have?",
     "23", "30 - 12 = 18. 18 + 5 = 23. The answer is 23."),
]
MATH_INSTR = "Solve the maths word problem."
STEP_PHRASE = "Let's think step by step."

# ---------------- sentiment ----------------
SENT_TEST = [
    ("The battery lasts all day and the screen is lovely.", "positive"),
    ("It broke after two days and support never answered.", "negative"),
    ("A warm, funny film that I would happily watch again.", "positive"),
    ("The soup was cold and the waiter was rude.", "negative"),
    ("Setup took one minute and everything just worked.", "positive"),
    ("I waited an hour and the food was bland.", "negative"),
    ("The hotel staff were kind and the room was spotless.", "positive"),
    ("Too loud, too long and the ending made no sense.", "negative"),
    ("Great value, and it arrived a day early.", "positive"),
    ("The zip failed on the first trip and the seams came apart.", "negative"),
    ("I loved the story and cried at the end.", "positive"),
    ("Slow, dull and full of mistakes. I want my money back.", "negative"),
    ("Friendly team, quick repair, fair price.", "positive"),
    ("The app crashes every time I open it.", "negative"),
    ("Beautiful views and a delicious breakfast.", "positive"),
    ("It does not work, and the box was damaged.", "negative"),
]
SENT_POOL = {
    "P1": ("The coffee was fresh and the staff smiled.", "positive"),
    "P2": ("An excellent book, clear and exciting.", "positive"),
    "P3": ("The seats were comfy and the show was a delight.", "positive"),
    "N1": ("The package was late and the box was crushed.", "negative"),
    "N2": ("Terrible sound and a screen that keeps freezing.", "negative"),
}
SENT_EX = {
    "0": [],
    "1": ["P1"],
    "3a": ["P1", "N1", "N2"],
    "3b": ["N1", "N2", "P1"],
    "3p": ["P1", "P2", "P3"],
}
SENT_INSTR = "Classify the sentiment of the review as positive or negative."
SENT_FMT = "Reply with one word: positive or negative."

# ---------------- json ----------------
JSON_TEST = [
    ("Maria Lopez is 34 years old and lives in Porto.", {"name": "Maria Lopez", "age": 34}),
    ("Our guide, Tariq Hassan, turned 52 last week.", {"name": "Tariq Hassan", "age": 52}),
    ("Chen Wei, 27, joined the team in May.", {"name": "Chen Wei", "age": 27}),
    ("At 41, Ingrid Olsen opened her own bakery.", {"name": "Ingrid Olsen", "age": 41}),
    ("The winner was Jack Brown, aged 19.", {"name": "Jack Brown", "age": 19}),
    ("Priya Nair, who is 63, retires on Friday.", {"name": "Priya Nair", "age": 63}),
    ("Luca Rossi is 8 years old and loves trains.", {"name": "Luca Rossi", "age": 8}),
    ("Fatima Khan (age 45) wrote the report.", {"name": "Fatima Khan", "age": 45}),
    ("Oscar Diaz has been 30 for a month now.", {"name": "Oscar Diaz", "age": 30}),
    ("Nina Petrova, a 22 year old student, won the prize.", {"name": "Nina Petrova", "age": 22}),
    ("The patient, Samuel Green, is 71.", {"name": "Samuel Green", "age": 71}),
    ("Aiko Tanaka is a 38 year old pilot.", {"name": "Aiko Tanaka", "age": 38}),
]
JSON_POOL = [
    ("Hugo Martin is 29 years old and works in Lyon.", {"name": "Hugo Martin", "age": 29}),
    ("Sara Ahmed, 56, runs the local library.", {"name": "Sara Ahmed", "age": 56}),
    ("At 17, Tom Baker won the race.", {"name": "Tom Baker", "age": 17}),
]
JSON_INSTR = "Extract the person's name and age from the text."
JSON_FMT = 'Reply with only a JSON object with the keys "name" (a string) and "age" (an integer).'


def jdump(d):
    return '{"name": "%s", "age": %d}' % (d["name"], d["age"])


def segments(task, instr, ex, fmt=False, reason="none", item="{ITEM}"):
    """Return the prompt as a list of (kind, text) blocks; kinds: ins, ex, fmt, q."""
    segs = []
    if task == "math":
        if instr:
            segs.append(("ins", MATH_INSTR))
        for q, d, s in MATH_SHOTS[:int(ex)]:
            ans = s if reason == "steps" else d
            segs.append(("ex", "Problem: %s\nAnswer: %s" % (q, ans)))
        tail = "Problem: %s\nAnswer:" % item
        if reason == "phrase":
            tail += " " + STEP_PHRASE
        segs.append(("q", tail))
    elif task == "sent":
        if instr:
            segs.append(("ins", SENT_INSTR))
        if fmt:
            segs.append(("fmt", SENT_FMT))
        for k in SENT_EX[ex]:
            segs.append(("ex", "Review: %s\nSentiment: %s" % SENT_POOL[k]))
        segs.append(("q", "Review: %s\nSentiment:" % item))
    else:
        if instr:
            segs.append(("ins", JSON_INSTR))
        if fmt:
            segs.append(("fmt", JSON_FMT))
        for t, d in JSON_POOL[:int(ex)]:
            segs.append(("ex", "Text: %s\nJSON: %s" % (t, jdump(d))))
        segs.append(("q", "Text: %s\nJSON:" % item))
    return segs


def build(task, instr, ex, fmt=False, reason="none", item=None):
    return "\n\n".join(t for _, t in segments(task, instr, ex, fmt, reason, item))
