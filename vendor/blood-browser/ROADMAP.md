# Roadmap

Blood Browser is pre-alpha. The following focus areas are grounded in the
repository's existing documentation and test suites; they are not release
commitments or dates.

## Compatibility and conformance

The project tracks browser behavior through the [conformance guide](docs/CONFORMANCE.md),
[WebDriver results](tests/webdriver/RESULTS.md), and suites for web-platform
and JavaScript tests. Useful contributions include reduced public test cases,
new regression coverage near the affected subsystem, and site compatibility
reports that compare Blood Browser with Chromium. Use the site-compatibility
issue form and remove sensitive data.

## Automation protocols and clients

Blood Browser documents CDP, WebDriver, BiDi, Playwright, Puppeteer, Selenium,
and MCP support in [the documentation](docs/CDP.md), [WebDriver guide](docs/WEBDRIVER.md),
and [MCP guide](docs/MCP.md). Help by testing a small reproduction against the
relevant client, documenting expected Chromium behavior, and adding a focused
test where practical.

## Rendering, performance, and portability

The repository maintains [benchmarks](docs/BENCHMARKS.md), portability notes in
[packaging/PORTABILITY.md](packaging/PORTABILITY.md), and native build workflows
for Linux and Apple silicon. Contributions are most useful when they preserve a
reproducible measurement or test, identify the compared Chromium version where
applicable, and avoid committing build output or fetched test suites.

## Documentation and operability

The [contribution guide](CONTRIBUTING.md) describes building and testing, and
[docs/SUPPORT.md](docs/SUPPORT.md) documents supported use. Improvements to
examples, diagnostics, installation instructions, and security guidance are
welcome when they can be checked against the documented commands. For security
issues, follow [SECURITY.md](SECURITY.md), not public issues.
