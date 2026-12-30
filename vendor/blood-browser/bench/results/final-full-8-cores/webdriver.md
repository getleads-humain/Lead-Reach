# Provisional WebDriver Classic · 2026-12-25T14:46:34.731Z

3e483fa3711b0c33f570e497beadc5a0880c7460

All browsers: normal WebDriver navigation (load), then cart state checks. 20 rounds after checked warm-up. Median / p10 / p90. Steal 0.4%.

Connect = fresh TCP + status. Session includes browser launch under ChromeDriver.

| Phase (ms) | blood | chrome | shell |
|---|---:|---:|---:|
| connect | 1.654 / 1.370 / 1.972 | 1.642 / 1.381 / 2.178 | 1.663 / 1.223 / 2.171 |
| session | 2.145 / 1.657 / 3.225 | 1040.107 / 982.979 / 1108.315 | 124.178 / 120.134 / 136.060 |
| tab | 5.619 / 3.813 / 7.719 | 64.448 / 51.793 / 74.208 | 44.296 / 37.063 / 51.132 |
| flow | 42.012 / 35.461 / 47.840 | 393.262 / 350.344 / 464.832 | 337.390 / 306.958 / 354.133 |
| total | 52.302 / 43.717 / 58.013 | 1488.753 / 1415.732 / 1628.786 | 512.189 / 484.478 / 529.548 |
