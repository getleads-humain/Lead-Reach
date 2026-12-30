# Provisional WebDriver Classic · 2026-12-24T03:57:11.063Z

c4681435cf5706451efc025196ce104020f91323

20 rounds after checked warm-up. Median / p10 / p90. Steal 19.8%. **Contended: discard for comparisons.**

Connect = fresh TCP + status. Session includes browser launch under ChromeDriver.

| Phase (ms) | blood | chrome | shell |
|---|---:|---:|---:|
| connect | 3.740 / 1.701 / 16.879 | 2.144 / 1.138 / 5.633 | 2.985 / 1.623 / 5.884 |
| session | 5.059 / 2.498 / 9.352 | 1602.888 / 1311.531 / 2052.860 | 197.518 / 138.165 / 254.163 |
| tab | 14.534 / 5.221 / 26.163 | 125.825 / 93.555 / 160.961 | 76.123 / 52.512 / 109.400 |
| flow | 68.258 / 46.776 / 108.453 | 853.830 / 591.953 / 1182.765 | 753.106 / 569.145 / 1088.834 |
| total | 95.579 / 61.833 / 167.460 | 2644.609 / 2044.755 / 3410.871 | 1076.500 / 824.504 / 1525.232 |
