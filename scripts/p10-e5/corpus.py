"""Knowledge base for P10.E5: ten invented documents (CC0, written for the lesson).

Every name, number and place is made up. Two small worlds: a company
handbook (Pellarin Optics, documents 0 to 5 and 8, 9) and a seaside town
(Wimbrel Cove, documents 6 and 7). Resemblance to real things is accidental.
"""

DOCS = [
    # 0
    ("Leave policy",
     "Every employee of Pellarin Optics who has worked there for at least two years is "
     "entitled to 27 days of paid annual leave. Employees in their first two years receive 22 days. "
     "Contractors are not paid for leave, but they may take unpaid days after agreeing the dates with their team lead.\n\n"
     "Unused annual leave can be carried into the next year, up to a maximum of 5 days, and carried days must be used before 31 March. "
     "Anything above the limit is lost, and the company does not pay it out when the year ends.\n\n"
     "Sick leave is paid in full for the first 9 days in a year. After that, pay depends on the doctor's certificate and is set by the people team. "
     "Parental leave is 16 weeks for either parent, and it can be split into two blocks if the manager is told 6 weeks ahead."),
    # 1
    ("Travel and expenses",
     "The meal allowance on a business trip abroad is 38 euros per day. For a trip inside the home country it is 21 euros per day. "
     "Receipts are needed for any single purchase above 15 euros, and the claim must be filed within 30 days of the trip.\n\n"
     "Staff fly in economy class when the flight is shorter than 6 hours. Longer flights may be booked in premium economy with the approval of a director. "
     "Hotels are capped at 140 euros per night, except in Venta, where the cap is 190 euros because prices there are higher.\n\n"
     "Taxis are allowed only when no train or bus runs at the needed hour. A private car used for work is paid at 0.31 euros per kilometre. "
     "Alcohol is never reimbursed, and the company will not repay a fine of any kind."),
    # 2
    ("IT and security",
     "Passwords must have at least 14 characters and must be changed every 180 days. A password may not be reused within one year. "
     "Every laptop is encrypted, and staff may not install software that is not on the approved list.\n\n"
     "A lost or stolen device must be reported within 2 hours to the security desk on extension 4410. "
     "The desk will lock the device from a distance and open a case, even outside office hours.\n\n"
     "Working from outside the office requires the VPN. The guest wireless network is for visitors only, and its password changes every Monday. "
     "Staff devices must never join the guest network, because it is not monitored."),
    # 3
    ("Lumen S2 specification",
     "The Lumen S2 smart glasses weigh 46 grams and run for 11 hours on one charge. A fast charge brings the battery to 80 percent in 35 minutes. "
     "The frame is rated IPX4, which protects against splashes but not against being dropped in water. The price is 349 euros.\n\n"
     "The Lumen S2 Pro is the larger model. It weighs 52 grams and runs for 9 hours, because its display is brighter. "
     "Its frame is rated IPX7, so it survives a short dip in water. The price of the Pro is 489 euros.\n\n"
     "Both models connect by Bluetooth 5.3 and keep their settings in a small app. The camera in the Pro records video at 1080 pixels, while the S2 takes still photos only."),
    # 4
    ("Returns and warranty",
     "A customer may return any Pellarin product within 45 days of delivery for a full refund, if it is in its original box. "
     "The refund is paid back to the original payment method within 10 days of the product arriving at the warehouse.\n\n"
     "Every product has a warranty of 30 months. The battery is covered for a shorter time, 12 months, because batteries wear out with use. "
     "A repair under warranty takes 8 working days on average, and the customer is sent a prepaid label.\n\n"
     "Damage caused by water above the product's rating, by a fall, or by opening the frame is not covered. In these cases the service team can still repair the product for a fee."),
    # 5
    ("Offices and canteen",
     "The headquarters in Lorrimar is open from 07:30 to 18:00 on weekdays. The laboratory in Venta opens later, at 08:00, and closes earlier, at 16:30. "
     "Neither site is open at weekends unless a manager has booked it.\n\n"
     "The canteen in Lorrimar serves lunch from 11:45 to 13:30. The Venta laboratory has no canteen, but it has a kitchen with a fridge and two microwaves.\n\n"
     "The car park in Lorrimar has 62 spaces and needs a permit, which is issued by the front desk. "
     "Visitors who arrive by car must register their number plate at the desk before 10:00."),
    # 6
    ("Wimbrel Cove: history",
     "Wimbrel Cove was founded in 1743 by a group of salt traders from the north. The town grew slowly, and today it has 8,420 inhabitants. "
     "The old salt warehouse by the harbour is now the town library.\n\n"
     "The lighthouse on Gannet Point is 31 metres tall and was built in 1861, after three ships were wrecked on the rocks in one winter. "
     "It stopped serving ships in 1979, when an automatic light was placed on the nearby breakwater, and it is now a small museum.\n\n"
     "Every year on the first Saturday of October the town holds Lantern Night. Children carry paper lanterns from the library down to the harbour, "
     "and the evening ends with a bonfire on the beach."),
    # 7
    ("Wimbrel Cove: visitor guide",
     "The ferry to the Isle of Brannock leaves from the harbour and takes 40 minutes. A single ticket costs 7.50 pounds, and the last boat back leaves the island at 17:15. "
     "The ferry does not run when the wind is above force 7.\n\n"
     "The town museum is closed on Tuesdays and open on all other days from 10:00 to 16:00. "
     "Bus line 12 connects the harbour with the railway station every 25 minutes. The market is held on Thursdays in the square.\n\n"
     "The beach car park costs 4.20 pounds for a whole day, and the machine accepts coins only. "
     "Dogs are allowed on the beach from October to April, but not in summer."),
    # 8
    ("New employees",
     "New employees at Pellarin Optics start with a probation period of 6 months. Each newcomer is given a mentor from another team, "
     "and the first week is spent on training and not on projects.\n\n"
     "Every employee has a training budget of 1,200 euros per year, which can pay for courses, books and conference tickets. "
     "The budget does not carry over to the next year.\n\n"
     "Remote work is allowed up to 3 days per week. Everyone must be reachable during the core hours, from 10:00 to 15:00, "
     "whether they work at home or in the office."),
    # 9
    ("Quality and production",
     "The prototype review takes place on the third Thursday of every month. A new design cannot go to production before it has passed two reviews in a row.\n\n"
     "The target defect rate for finished glasses is below 0.8 percent. Every lot is checked by sampling, and a lot with more than 2 percent defects is stopped and sent back for inspection.\n\n"
     "The lens coating is supplied by Marrow and Finch. The coating machines are calibrated every 400 hours of running time, "
     "and the calibration record is signed by the shift supervisor."),
]

# (question, accepted answer strings (lower-case substrings), evidence sentence (exact substring of a doc), doc index)
QA = [
    ("How many days of paid annual leave does an employee with three years at Pellarin Optics get?",
     ["27"], "is entitled to 27 days of paid annual leave.", 0),
    ("What is the largest number of unused leave days that can be carried into the next year?",
     ["5 days", "five days", "5"], "up to a maximum of 5 days", 0),
    ("How long is parental leave at Pellarin Optics?",
     ["16 weeks", "sixteen weeks"], "Parental leave is 16 weeks for either parent", 0),
    ("What is the daily meal allowance on a business trip abroad?",
     ["38"], "The meal allowance on a business trip abroad is 38 euros per day.", 1),
    ("What is the hotel cap per night in Venta?",
     ["190"], "the cap is 190 euros because prices there are higher.", 1),
    ("How much does the company pay per kilometre for a private car used for work?",
     ["0.31"], "paid at 0.31 euros per kilometre.", 1),
    ("How many characters must a Pellarin password have at least?",
     ["14", "fourteen"], "Passwords must have at least 14 characters", 2),
    ("Within how many hours must a lost device be reported to the security desk?",
     ["2 hours", "two hours", "2"], "must be reported within 2 hours to the security desk", 2),
    ("On what day does the guest wireless password change?",
     ["monday"], "its password changes every Monday.", 2),
    ("How long does the Lumen S2 run on one charge?",
     ["11 hours", "eleven hours", "11"], "run for 11 hours on one charge.", 3),
    ("How much does the Lumen S2 Pro cost?",
     ["489"], "The price of the Pro is 489 euros.", 3),
    ("What is the water rating of the Lumen S2 frame?",
     ["ipx4"], "The frame is rated IPX4", 3),
    ("Within how many days of delivery can a Pellarin product be returned for a full refund?",
     ["45"], "within 45 days of delivery for a full refund", 4),
    ("How many months is the battery covered by the warranty?",
     ["12"], "The battery is covered for a shorter time, 12 months", 4),
    ("At what time does the laboratory in Venta close?",
     ["16:30", "4:30"], "closes earlier, at 16:30.", 5),
    ("How many parking spaces does the car park in Lorrimar have?",
     ["62"], "The car park in Lorrimar has 62 spaces", 5),
    ("In what year was the lighthouse on Gannet Point built?",
     ["1861"], "was built in 1861", 6),
    ("What is the population of Wimbrel Cove?",
     ["8,420", "8420"], "today it has 8,420 inhabitants.", 6),
    ("On which weekday is the town museum of Wimbrel Cove closed?",
     ["tuesday", "tuesdays"], "The town museum is closed on Tuesdays", 7),
    ("How much does a single ferry ticket to the Isle of Brannock cost?",
     ["7.50"], "A single ticket costs 7.50 pounds", 7),
    ("How many hours of training budget...", [], "", 8),  # placeholder removed below
    ("What is the training budget per employee per year at Pellarin Optics?",
     ["1,200", "1200"], "training budget of 1,200 euros per year", 8),
    ("How many months is the probation period for new employees?",
     ["6 months", "six months", "6"], "a probation period of 6 months.", 8),
    ("How often are the coating machines calibrated?",
     ["400 hours", "400"], "calibrated every 400 hours of running time", 9),
]
QA = [q for q in QA if q[1]]

# A reply that also names one of these is wrong (a list of weekdays is not the answer).
REJECT = {18: ["monday", "wednesday", "thursday", "friday", "saturday", "sunday"]}


# Filler documents: the 84 one-sentence passages of P10.E4 (CC0), so that the store
# is a bit larger than the ten documents above. Each is its own document and one chunk.
import importlib.util as _u, os as _os
_spec = _u.spec_from_file_location("e4corpus", _os.path.join(_os.path.dirname(__file__), "..", "p10-e4", "corpus.py"))
_m = _u.module_from_spec(_spec)
_spec.loader.exec_module(_m)
N_MAIN = len(DOCS)
DOCS = DOCS + [("E4 passage %d" % i, p) for i, p in enumerate(_m.PASSAGES)]
