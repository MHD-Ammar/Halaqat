# API end-to-end checks

`run-all.sh` builds a fresh database, runs migrations and the seed, starts the API and runs:
- `api-flow.sh`: milestones, claims, login bonus, store edge cases, seasonal events
- `tenant-flow.sh`: a second mosque is created and every module is checked for leaks between mosques

Requirements: bash (Git Bash on Windows), `psql`, `curl`, `jq`, and a `.env` whose `DB_NAME` ends in `_test`
(the script drops and recreates that database).

```bash
bash scripts/e2e/run-all.sh
```
