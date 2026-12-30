# Provisional · Production training replay

Rows for other browsers were left out.

**Production gate missed. Diagnostic only; no speed claim.**

3e483fa3711b0c33f570e497beadc5a0880c7460 · AMD EPYC × 8 · Linux 7.0.0-44-generic

Selected 240 of 240; ≥5 external scripts: 206. 20 throughput rounds. Warm fan-out 16.

Review before publishing. Unsaturated cells do not establish the all-core target.

All spreads: median / p10 / p90 / max. Memory MiB, CPU seconds per page. Above 1 GB uses PSS or charged cgroup peak. Threshold counts include failed serial attempts. Ratios use matched passes only.

|Serial|Work|Blood wait|Shell wait|Engine|Paired / tried|Errors / wrong|ms|CPU|PSS|RSS|cgroup|>5 s / >1 GB|Worst all ms / PSS / cgroup|
|---|---|---|---|---|---:|---|---|---|---|---|---|---|---|

|Serial|Work|Blood wait|Shell wait|Shell/Blood wall|CPU ratio|PSS ratio|Cgroup ratio|Blood higher ms / PSS / cgroup (pages)|
|---|---|---|---|---|---|---|---|---|

|Warm work|Blood wait|Shell wait|Mix / selected|Engine|Pages / missing / wrong|pages/s|CPU|Browser CPU %|Host busy %|Batch PSS|Batch RSS|Batch cgroup|Blood/shell pps medians|Saturated|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

speed · production scorer (networkidle): content 237/240 (previous 240, lost 3), visual 231/240 (previous 172, lost 0), errors 0.

slow · production scorer (networkidle): content 35/40 (previous 18, lost 1), visual 32/40 (previous 9, lost 0), errors 0.
