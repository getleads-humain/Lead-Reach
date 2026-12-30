"""Reproduce the rows A/B with order reversal, retaining all phase samples."""
import argparse
import csv
import json
import random
from pathlib import Path
from statistics import median
import tempfile

import dom


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("-n", type=int, default=20)
    args = parser.parse_args()
    if args.n < 2:
        parser.error("need at least two pairs")
    _, setup, src = next(case for case in dom.programs() if case[0] == "rows")
    results = []
    with tempfile.TemporaryDirectory() as d:
        for i in range(args.n):
            pair = {}
            for j in [i % 2, 1 - i % 2]:
                path = (args.baseline, args.candidate)[j]
                ms, gc, value = dom.blood(Path(d), path, setup, src)
                phases = json.loads(value)
                if phases.pop("nodes") != 80006:
                    raise ValueError("unexpected row count")
                pair[j] = dict(total=round(ms, 3), gc=round(gc, 3), **phases)
            results.append(pair)
    with args.output.open("w") as f:
        writer = csv.writer(f, delimiter="\t", lineterminator="\n")
        writer.writerow(["pair", "first", "version", *results[0][0]])
        for i, pair in enumerate(results):
            for j in (0, 1):
                writer.writerow([i, i % 2, j, *pair[j].values()])
    rng = random.Random(4096)
    print("phase\told_ms\tnew_ms\tmedian_delta_ms\tnew_faster\tfirst_delta\tsecond_delta\tlow\thigh")
    for key in results[0][0]:
        a, b = ([pair[j][key] for pair in results] for j in (0, 1))
        diff = [y - x for x, y in zip(a, b)]
        # Resample complete pairs; CPU drift across phases is shared.
        bootstrap = sorted(median(rng.choices(diff, k=len(diff))) for _ in range(10000))
        print(key, *[round(v, 3) for v in (median(a), median(b), median(diff),
              sum(x < 0 for x in diff), median(diff[1::2]), median(diff[::2]),
              bootstrap[249], bootstrap[9749])], sep="\t")


if __name__ == "__main__":
    main()
