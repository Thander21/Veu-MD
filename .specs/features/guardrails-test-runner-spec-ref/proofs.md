# guardrails-test-runner-spec-ref proofs

**HEAD**: 0ffa620
**Tree**: dirty - package.json, scripts/test_code_viewer.mjs, scripts/test_wiki_links.mjs, src-tauri/Cargo.lock, src-tauri/Cargo.toml
**Shell**: C:/Program Files/Git\bin\bash.exe
**Result**: 9 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run rust / test commands::guardrails_cmd::tests::test_spec_ref_detects_missing_and_present_tags ... ok` | pass |
| C2 | `run rust / test commands::guardrails_cmd::tests::test_spec_ref_enforced_vs_advisory_status ... ok` | pass |
| C3 | `run rust / test commands::guardrails_cmd::tests::test_detect_test_runner_manifests ... ok` | pass |
| C4 | `run rust / test commands::guardrails_cmd::tests::test_runner_isolation_timeout_and_cancellation ... ok` | pass |
| C5 | `run unit / ✓ BL-004 frontend store, UI telemetry, and PTY injection verified` | pass |
| Build | `npm run check` | pass |
| Build | `npm run check:rust` | pass |
| Build | `npm test` | pass |
| Build | `npm run test:rust` | pass |

## Output

`Run rust` - exit 0

```


running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s


running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

    Finished `test` profile [unoptimized + debuginfo] target(s) in 0.84s
     Running unittests src\lib.rs (src-tauri\target\debug\deps\veu_md_lib-c8bd1b8441e31281.exe)
     Running unittests src\main.rs (src-tauri\target\debug\deps\veu_md-17e5a07cc1d3af9b.exe)
   Doc-tests veu_md_lib
```

`Run unit` - exit 0

```
--- Testando: Guardrails Determinísticos, SPEC-REF & Runner de Testes (BL-004) ---
✓ BL-004 frontend store, UI telemetry, and PTY injection verified
```
