# Project checkpoint · December 20, 2026 UTC

Started from main at ded3d1c. This checkout owns the record. See [the scope and council decision](SPEC.md). Three independent advisers selected Matt Pocock's vertical tests and parallel review approach. No paid service, broker connection or authorization for real trades was used.

## Published and verified

- [Courtline on Pages](https://cme-nba-trading.pages.dev/) returned HTTP 200. The static deployment [a9230073](https://a9230073.cme-nba-trading.pages.dev/) used the web tree at be87e5f. Verified content security headers and the deployed app with headless Chrome. GitHub is private. Only site files are public.
- The [basketball study](STUDY.md) at 183ca18 covers 6,150 prior games and 410 current-season finals. Team decomposition 9332d05 and sensitivity check 92aad0d retain the freeze. Independent reruns measured a maximum 0.078 point shift in the December snapshot after three input corrections.
- Commit a8a994d freezes the first prospective study. Its 60 forecasts reproduced to six decimal places. Offline replication 61159e0 reproduced web data, windows and team report byte for byte.
- 21 Python tests and 17 Node tests passed. Browser checks exercised all 60 projections, filtering, sorting, keyboard and mobile navigation, pricing and stale display prevention, incomplete JSON and horizontal reflow at 320, 390, 768, 1024 and 1440 CSS pixels. This was browser emulation without physical-device or assistive-technology user testing.

## Independent review

### Standards

Corrected four issues. The replay now rejects contradictory product-month definitions. The chart shows uncertainty only at the calibrated endpoint. Browser Back restores the team list. Tiny dollar estimates retain their sign and precision. Added incomplete-bound rejection. Definition authenticity still requires independent evidence.

### Spec

Corrected four issues. Browser Back and dollar precision overlapped with standards findings. The desk now labels the retrospective start and reports active-team coverage. The [replay schema](REPLAY.md) includes all four required files. The independent quantitative review also identified realized schedules, neutral-site labels, correlated rows and the risk of treating game windows as listed expiries.

## Next evidence

1. Score the locked [forward test](FORWARD.md) only when boxes are final and schedules reconcile, no earlier than December 28, 2026 and January 18, 2027 Eastern. No automated job has been scheduled.
2. Reconcile the December 31 methodology filing and secure permitted, zero-cost contract definitions, executable books and settlements before a real historical replay. Do not treat website prices as a reusable feed. Keep an unresolved record when an input is missing.
3. Retain the research-only release. Any future execution project requires separate authorization and budget, account eligibility, fill and margin evidence, risk limits, reconciliation and a shutdown test. There is no estimated strategy ROI.
