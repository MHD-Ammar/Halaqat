# Halaqat docs

Short notes on how the app works, for whoever works on it next.

| File | What it covers |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the parts fit: request flow, tenancy, sign-in, XP, memory, saving on a weak connection; adding a route or a screen |
| [COMPONENTS.md](COMPONENTS.md) | The reusable web pieces (form fields, lists, buttons, messages, helpers) and when to use each |
| [API.md](API.md) | Every API route and who may call it |
| [TESTING.md](TESTING.md) | Every role and flow, what checks it, and what is still missing |
| [features.md](features.md) | What each feature does and where its code lives |
| [DESIGN.md](DESIGN.md) | The design rules every screen follows (binding) |
| [data-deletion.md](data-deletion.md) | What is deleted softly, what stays hard, and why |
| [adr/](adr/) | Decisions on record, one file each |
| [../scripts/e2e/README.md](../scripts/e2e/README.md) | The API checks |
| [../.claude/CLAUDE.md](../.claude/CLAUDE.md) | Project map, commands and the rules before a push |

How to run it locally is in the [main README](../README.md).
