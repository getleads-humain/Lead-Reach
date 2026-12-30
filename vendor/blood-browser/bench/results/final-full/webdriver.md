# Provisional WebDriver Classic · 2026-12-25T13:37:22.242Z

3e483fa3711b0c33f570e497beadc5a0880c7460

All browsers: normal WebDriver navigation (load), then cart state checks. 20 rounds after checked warm-up. Median / p10 / p90. Steal 0.0%.

Connect = fresh TCP + status. Session includes browser launch under ChromeDriver.

| Phase (ms) | blood | chrome | shell |
|---|---:|---:|---:|
| connect | 0.807 / 0.583 / 1.070 | 0.661 / 0.495 / 1.061 | 0.932 / 0.509 / 1.158 |
| session | 0.988 / 0.808 / 1.165 | 511.731 / 465.228 / 575.132 | 59.147 / 58.195 / 65.342 |
| tab | 1.705 / 1.421 / 2.562 | 27.982 / 23.358 / 45.890 | 22.293 / 20.288 / 22.865 |
| flow | 13.856 / 12.381 / 18.472 | 133.380 / 118.817 / 160.080 | 100.236 / 91.174 / 109.688 |
| total | 17.701 / 15.194 / 23.258 | 671.016 / 610.222 / 795.236 | 184.584 / 169.735 / 192.754 |
