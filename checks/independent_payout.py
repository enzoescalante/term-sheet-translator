#!/usr/bin/env python3
"""A second, independent solver for the startup financing teaching tool.

It works out who owns what and who gets paid when the company is sold,
using exact fractions, then checks a grid of the app's answers against its own.

Money is in millions. The simple investor (SAFE) puts in 1. The Series A
investor puts in 5 at a value of 20 before the new money. Founders start
with 8,000,000 shares.

Usage:
    python3 independent_payout.py path/to/grid.json
    python3 independent_payout.py --self-test
"""
import json
import math
import sys
from fractions import Fraction
from itertools import product
from multiprocessing import Pool

FOUNDER_SHARES = 8_000_000
SAFE_MONEY = 1
A_MONEY = 5
A_PRE_MONEY = 20
TOLERANCE = 1e-6
HOLDERS = ("founders", "team", "safe", "seriesA")

CAPS = (None,) + tuple(range(4, 21))
POOLS = tuple(range(0, 21))
MODES = ("existing", "everyone")
MULTIPLES = (1, 2)
PARTICIPATING = (False, True)
PRICES = tuple(Fraction(i, 2) for i in range(201))


def ownership(cap, pool_pct, mode):
    """Return the share of the company held by each of HOLDERS."""
    pool = Fraction(pool_pct, 100)
    founders = Fraction(FOUNDER_SHARES)
    # In "existing" mode the pool is created before the Series A price is set.
    early_pool = pool if mode == "existing" else Fraction(0)
    # New shares as a part of all shares after the round.
    new_part = Fraction(A_MONEY, A_PRE_MONEY + A_MONEY)
    # The pool as a part of all shares before the new money.
    q = early_pool / (1 - new_part)

    # At the Series A price: S = (F + S + P) / 20, and F + S + P = (F + S) / (1 - q).
    safe = founders / (A_PRE_MONEY * (1 - q) / SAFE_MONEY - 1)
    if cap is not None:
        # At the cap price: S = (F + S) / cap.
        at_cap = founders / (Fraction(cap, SAFE_MONEY) - 1)
        if at_cap > safe:  # a tie stays with the Series A price
            safe = at_cap

    before_money = (founders + safe) / (1 - q)
    team = q * before_money
    price = Fraction(A_PRE_MONEY) / before_money
    series_a = A_MONEY / price
    total = before_money + series_a
    owns = (founders / total, team / total, safe / total, series_a / total)

    if mode == "everyone":
        f, _, s, a = (x * (1 - pool) for x in owns)
        owns = (f, pool, s, a)
    return owns


def waterfall(sale, owns, prefs, takes, participating):
    """Pay out one sale.

    prefs and takes are (SAFE, Series A). takes says whether each investor
    collects its preference. Returns payouts in HOLDERS order.
    """
    claims = [p if t else 0 for p, t in zip(prefs, takes)]
    claimed = sum(claims)
    if sale <= claimed:
        if claimed == 0:
            return (Fraction(0),) * 4
        return (Fraction(0), Fraction(0),
                sale * claims[0] / claimed, sale * claims[1] / claimed)

    rest = sale - claimed
    shares_rest = [True, True,
                   participating or not takes[0],
                   participating or not takes[1]]
    base = sum(o for o, inside in zip(owns, shares_rest) if inside)
    pay = [rest * o / base if inside else Fraction(0)
           for o, inside in zip(owns, shares_rest)]
    pay[2] += claims[0]
    pay[3] += claims[1]
    return tuple(pay)


def payouts(sale, owns, multiple, participating):
    """Return the list of distinct stable payouts. Exactly one is expected."""
    prefs = (Fraction(multiple * SAFE_MONEY), Fraction(multiple * A_MONEY))
    if participating:
        return [waterfall(sale, owns, prefs, (True, True), True)]

    table = {takes: waterfall(sale, owns, prefs, takes, False)
             for takes in product((True, False), repeat=2)}
    stable = []
    for (safe_takes, a_takes), pay in table.items():
        if table[(not safe_takes, a_takes)][2] > pay[2]:
            continue
        if table[(safe_takes, not a_takes)][3] > pay[3]:
            continue
        if pay not in stable:
            stable.append(pay)
    return stable


def solve_setting(setting):
    """Solve every sale price for one setting, caching the ownership.

    Returns (ownership in percent, list per price of candidate payouts),
    converted to floats only at the end.
    """
    cap, pool_pct, mode, multiple, participating = setting
    owns = ownership(cap, pool_pct, mode)
    percents = tuple(float(100 * x) for x in owns)
    by_price = [[tuple(float(x) for x in pay)
                 for pay in payouts(price, owns, multiple, participating)]
                for price in PRICES]
    return percents, by_price


def is_number(value):
    return (isinstance(value, (int, float)) and not isinstance(value, bool)
            and math.isfinite(value))


def row_key(row):
    """Return (setting, price index) for a valid row, otherwise None."""
    if not isinstance(row, list) or len(row) != 14:
        return None
    cap, pool_pct, mode, multiple, participating, price = row[:6]
    numbers = [pool_pct, multiple, price] + ([] if cap is None else [cap])
    if not all(is_number(x) for x in numbers):
        return None
    if not isinstance(participating, bool):
        return None
    if (cap not in CAPS or pool_pct not in POOLS or mode not in MODES
            or multiple not in MULTIPLES):
        return None
    index = price * 2
    if index != int(index) or not 0 <= index < len(PRICES):
        return None
    cap = None if cap is None else int(cap)
    return (cap, int(pool_pct), mode, int(multiple), participating), int(index)


def differences(actual, expected):
    """List (column name, expected, actual) for numbers that do not agree."""
    names = ["payout " + h for h in HOLDERS] + ["owns " + h for h in HOLDERS]
    return [(n, e, a) for n, a, e in zip(names, actual, expected)
            if not is_number(a) or abs(a - e) > TOLERANCE]


def check(path):
    with open(path, encoding="utf-8") as handle:
        rows = json.load(handle)
    if not isinstance(rows, list):
        print("Problem: the file is not one JSON array of rows.")
        return 1

    settings = list(product(CAPS, POOLS, MODES, MULTIPLES, PARTICIPATING))
    with Pool() as workers:
        solved = dict(zip(settings, workers.map(solve_setting, settings, 16)))

    # Count ambiguous cases over the whole grid, whatever the file holds.
    ambiguous = [(s, float(PRICES[i]), c)
                 for s in settings
                 for i, c in enumerate(solved[s][1]) if len(c) != 1]

    seen = set()
    bad_rows, repeated, mismatches = [], [], []
    for number, row in enumerate(rows):
        key = row_key(row)
        if key is None:
            bad_rows.append((number, row))
            continue
        if key in seen:
            repeated.append((number, row[:6]))
        seen.add(key)
        setting, index = key
        percents, by_price = solved[setting]
        # With more than one stable payout, report against the closest one.
        options = [differences(row[6:], pay + percents)
                   for pay in by_price[index]] or [[("no stable payout", None, None)]]
        wrong = min(options, key=len)
        if wrong:
            mismatches.append((number, row[:6], wrong))

    missing = len(settings) * len(PRICES) - len(seen)
    print(f"Rows checked: {len(rows) - len(bad_rows)} of {len(rows)}")
    print(f"Rows off the grid or badly formed: {len(bad_rows)}")
    print(f"Repeated combinations: {len(repeated)}")
    print(f"Missing combinations: {missing}")
    print(f"Mismatched rows: {len(mismatches)}")
    print(f"Ambiguous cases: {len(ambiguous)}")

    for number, row in bad_rows[:10]:
        print(f"  bad row {number}: {row}")
    for number, inputs in repeated[:10]:
        print(f"  repeated at row {number}: {inputs}")
    if missing:
        gaps = ((s, float(PRICES[i])) for s in settings
                for i in range(len(PRICES)) if (s, i) not in seen)
        for _, gap in zip(range(10), gaps):
            print(f"  missing: {gap}")
    for number, inputs, wrong in mismatches[:10]:
        print(f"  mismatch at row {number}: {inputs}")
        for name, expected, actual in wrong:
            print(f"    {name}: expected {expected}, got {actual}")
    for setting, price, candidates in ambiguous[:10]:
        print(f"  ambiguous: {setting} price {price}: {candidates}")

    problem = bad_rows or repeated or missing or mismatches or ambiguous
    print("FAIL" if problem else "PASS")
    return 1 if problem else 0


def self_test():
    F = Fraction
    failures = 0

    def expect(label, actual, wanted):
        nonlocal failures
        ok = actual == wanted
        failures += not ok
        print(("ok    " if ok else "WRONG ") + label)
        if not ok:
            print(f"      expected {[str(x) for x in wanted]}")
            print(f"      got      {actual}")

    def own(label, args, percents):
        expect(label, list(ownership(*args)), [F(p) / 100 for p in percents])

    def pay(label, args, sale, multiple, participating, wanted):
        result = payouts(F(sale), ownership(*args), multiple, participating)
        expect(label, result, [tuple(F(x) for x in wanted)])

    # A: no cap, no pool. S = (F+S)/20 so S = F/19. New shares = (F+S)/4.
    # All shares = 5/4 * 20F/19 = 25F/19. Founders 19/25, SAFE 1/25, A 1/5.
    a = (None, 0, "existing")
    own("A ownership", a, (76, 0, 4, 20))
    # Sale 100: both convert (4 > 1 and 20 > 5).
    pay("A sale 100", a, 100, 1, False, (76, 0, 4, 20))
    # Sale 10: SAFE converting gets (10-5)*4/80 = 0.25 < 1, A converting gets
    # (10-1)*20/96 = 1.875 < 5. Both take; founders get 10-6 = 4.
    pay("A sale 10", a, 10, 1, False, (4, 0, 1, 5))
    # Sale 3 is under the 6 of preferences: split 1 to 5.
    pay("A sale 3", a, 3, 1, False, (0, 0, "1/2", "5/2"))
    pay("A sale 0", a, 0, 1, False, (0, 0, 0, 0))

    # B: cap 10, pool 10 existing. q = 0.10/0.8 = 1/8.
    # Cap: S = F/9. Series A price: S = F/(20*7/8 - 1) = F/16.5. Cap wins.
    # Before money = (10F/9)/(7/8) = 80F/63. All = 100F/63.
    # Founders 63%, pool 10%, SAFE 7%, A 20%.
    b = (10, 10, "existing")
    own("B ownership", b, (63, 10, 7, 20))
    # 2x participating, sale 100: prefs 2 and 10, then 88 by ownership.
    # Founders 55.44, team 8.8, SAFE 2+6.16, A 10+17.6.
    pay("B sale 100 2x participating", b, 100, 2, True,
        ("55.44", "8.8", "8.16", "27.6"))

    # C: cap 4, pool 20 everyone. No pool: S = F/3, new = F/3, all = 5F/3, so
    # 60/20/20. Shrink by 0.8 and add the pool: 48, 20, 16, 16.
    c = (4, 20, "everyone")
    own("C ownership", c, (48, 20, 16, 16))
    # Sale 10: SAFE converting gets 5*16/84 < 1, A converting gets 9*16/84 < 5.
    # Both take; 4 left splits 48 to 20.
    pay("C sale 10", c, 10, 1, False, ("48/17", "20/17", 1, 5))
    # Sale 12: SAFE converts, 7*16/84 = 4/3 > 1. A converting gets
    # 12*0.16 = 1.92 < 5. Founders 7*48/84 = 4, team 7*20/84 = 5/3.
    pay("C sale 12", c, 12, 1, False, (4, "5/3", "4/3", 5))

    # D: tie. Cap 15, pool 20 existing. q = 1/4. Both routes give F/14.
    # All = 5/4 * (15F/14)/(3/4) = 25F/14. Founders 56%, SAFE 4%.
    own("D ownership at a tie", (15, 20, "existing"), (56, 20, 4, 20))

    # E: no cap, pool 20 everyone: case A times 0.8, plus the pool.
    own("E ownership", (None, 20, "everyone"), ("60.8", 20, "3.2", 16))

    print("self-test passed" if not failures else f"{failures} self-test failures")
    return 1 if failures else 0


def main(argv):
    if len(argv) != 2:
        print(__doc__)
        return 2
    return self_test() if argv[1] == "--self-test" else check(argv[1])


if __name__ == "__main__":
    sys.exit(main(sys.argv))
