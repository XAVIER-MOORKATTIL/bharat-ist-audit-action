# bharat-ist-audit-action

GitHub Action wrapper around [`bharat-ist-audit`](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos) CLI.

## Usage

```yaml
name: G.S.R. 761(E) Compliance Audit

on: [push]

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: XAVIER-MOORKATTIL/bharat-ist-audit-action@v1
        with:
          mode: system-audit
          ntp-server: time.nplindia.org
          report-path: dossier.html
```

## Inputs

| Input | Description | Default |
|-------|-------------|---------|
| `mode` | CLI command: `now` / `check` / `system-audit` | `system-audit` |
| `ntp-server` | Override NTP server for live offset probe | `time.nplindia.org` |
| `report-path` | Write HTML dossier to path (e.g. `dossier.html`) | — |
| `args` | Extra CLI args (e.g. `--no-network`) | — |

## Outputs

| Output | Description |
|--------|-------------|
| `exit-code` | 0 = compliant • 1 = foreign sync • 2 = error |

---

*Zero runtime dependencies. Publishes via `npm publish --provenance` with CycloneDX SBOM.*