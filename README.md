<br />
<div align="center">  
  <img src="https://raw.githubusercontent.com/mcarvin8/aplint-vscode/main/images/icon.png"
     width="128"
     alt="APLint logo">
  <h1 align="center">APLint for GitHub Actions </h1>

  <p align="center">
    Run aplint, a fast Salesforce linter written in Rust, in GitHub Actions.<br /><br />
    Check Apex, Flows, Aura JavaScript, LWC JavaScript and TypeScript, and project text files.
    Validate Salesforce metadata references, annotate pull requests or generate SARIF for GitHub code scanning.
  </p>
</div>

[![Crates.io](https://img.shields.io/crates/v/aplint.svg)](https://crates.io/crates/aplint)
[![GitHub Marketplace](https://img.shields.io/github/v/release/mcarvin8/aplint-action?label=GitHub%20Action)](https://github.com/marketplace/actions/aplint-salesforce-linter)

[Rules](https://mcarvin8.github.io/aplint/rules/) · [Configuration](https://github.com/mcarvin8/aplint/blob/main/docs/configuration.md) · [Benchmarks](https://mcarvin8.github.io/aplint/benchmarks/)

## Quick start

Save this workflow as `.github/workflows/aplint.yml` to run `mcarvin8/aplint-action@v1` on pull requests.
The `version` input pins the aplint engine separately. Omit it to use the latest stable engine.

```yaml
name: Salesforce lint
on: [pull_request]
permissions:
  contents: read
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: mcarvin8/aplint-action@v1
        with:
          paths: force-app
          version: '0.14.0'
```

By default, aplint discovers your `aplint.toml`, annotates findings and fails on any severity.
The job summary includes the engine version and counts. Use `fail-on-findings: false`
for advisory checks. Installation and scan errors still fail the step.

## Check only Lightning Web Components

Use `select: lwc` to run the [48 LWC JavaScript and TypeScript rules](https://github.com/mcarvin8/aplint/blob/v0.14.0/docs/rules.md#lwc-javascript-and-typescript)
on files directly inside `lwc/<bundle>/`. No ESLint setup is required.

```yaml
- uses: mcarvin8/aplint-action@v1
  with:
    version: '0.14.0'
    paths: force-app
    select: lwc
```

## Validate Salesforce metadata references

With aplint 0.14.0 or newer, check permission sets, profiles, Flow calls and LWC imports
against the package directories in `sfdx-project.json`. No Salesforce org connection is required.

The [ten metadata rules](https://mcarvin8.github.io/aplint/rules/#metadata) are opt-in.
Add the following section to `aplint.toml` if your checkout includes all four inventories.
Remove any line for a type you keep only partially in source control, since missing local
definitions can make valid references look broken.

```toml
[metadata]
complete-apex-classes = true
complete-custom-objects = true
complete-custom-fields = true
complete-flows = true
```

Add this step after checkout to run only the enabled metadata checks.

```yaml
- uses: mcarvin8/aplint-action@v1
  with:
    version: '0.14.0'
    paths: force-app
    config: aplint.toml
    select: metadata
```

To include these checks in the quick start, commit the configuration and keep the default
rule selection. If you already use an explicit `select` list, add `metadata` to it.
See [metadata configuration](https://github.com/mcarvin8/aplint/blob/v0.14.0/docs/configuration.md#salesforce-metadata)
for the rules enabled by each flag.

## Limit a scan to a deployment

Generate the manifest before this step. Paths and manifests accept one entry per line.
Use a committed baseline to report only new findings.

```yaml
- uses: mcarvin8/aplint-action@v1
  with:
    paths: |
      force-app
      packages/shared
    manifest: delta/package/package.xml
    config: aplint.toml
    baseline: aplint-baseline.json
    select: security,flow,xpath
```

## GitHub code scanning

Enable code scanning and grant the job `contents: read` and `security-events: write`.
Private repositories may also require `actions: read`. Add these steps after checkout.
Use the upload step even when findings fail the lint step.

```yaml
- uses: mcarvin8/aplint-action@v1
  id: lint
  with:
    format: sarif
- uses: github/codeql-action/upload-sarif@v4
  if: always() && steps.lint.outputs.report != ''
  with:
    sarif_file: ${{ steps.lint.outputs.report }}
```

The [sandbox workflow](https://github.com/mcarvin8/aplint-sandbox/blob/main/.github/workflows/aplint.yml)
shows how to display SARIF findings in the job summary and upload the report as an artifact
without enabling code scanning.

## Inputs

| Input | Default | Purpose |
| --- | --- | --- |
| `version` | `latest` | Stable Rust release, with optional v prefix. Pin an exact version for reproducibility. |
| `paths` | `.` | Files or directories relative to the checkout, one per line. Shell globs are not expanded. |
| `config` | auto | Use a specific aplint.toml. |
| `select` | configuration | Comma-separated codes, names or categories. |
| `ignore` | configuration | Additional comma-separated exclusions. |
| `manifest` | none | One or more package.xml files, one per line. |
| `baseline` | none | Existing baseline JSON. |
| `cache` | `false` | Reuse local findings in `.aplint_cache`. Persist that directory separately for reuse across jobs. |
| `format` | `github` | Annotations, or choose `json` or `sarif` for a report file. |
| `output-file` | `aplint.json` or `aplint.sarif` | New file in an existing directory. Existing files are never overwritten. |
| `fail-on-findings` | `true` | Fail the step for any findings. |

## Outputs

Use the step ID to read outputs such as `${{ steps.lint.outputs.findings }}`.

- `version` is the resolved engine version.
- `findings`, `errors`, `warnings` and `info` are counts.
- `exit-code` is 0 for clean, 1 for findings even in advisory mode, or 2 for an Action failure.
- `report` is the absolute JSON or SARIF path. Upload it in a separate step to retain it.

## Runner requirements

Use a runner with Node 24 Action support, tar and access to GitHub release assets.
The downloader selects Linux (glibc or musl), macOS or Windows on x64 or ARM64.
GitHub runners do not support JavaScript actions in Alpine job containers on ARM64.
Use a glibc-based container or run directly on the ARM64 runner instead.
Verified binaries are reused from the runner tool cache when available.
Reports are buffered in memory with a 128 MiB limit.
