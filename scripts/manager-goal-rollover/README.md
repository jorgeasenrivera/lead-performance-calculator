# Manager goal rollover probe

With repository dependencies installed and Playwright plus Chromium and WebKit available, run
`node scripts/manager-goal-rollover/probe.mjs` from the repository root.
Set `SAGE_PLAYWRIGHT_MODULE` to an absolute module path if Playwright is
installed separately. Optional `SAGE_CHROMIUM` and `SAGE_WEBKIT` override
browser executables.

The fixture serves real Manager components over loopback, freezes the
Eastern clock around midnight, and records fictional save callbacks.
To repeat the negative control, copy this directory into a clean 5872480
checkout and pass `--baseline`. The probe does not contact production.
