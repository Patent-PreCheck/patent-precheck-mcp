# @patentprecheck/mcp — Patent PreCheck CLI + MCP server

[![npm version](https://img.shields.io/npm/v/@patentprecheck/mcp.svg)](https://www.npmjs.com/package/@patentprecheck/mcp)
[![npm downloads](https://img.shields.io/npm/dm/@patentprecheck/mcp.svg)](https://www.npmjs.com/package/@patentprecheck/mcp)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-listed-1f6feb.svg)](https://registry.modelcontextprotocol.io)
[![Patent PreCheck scored](https://patentprecheck.com/img/badges/patent-precheck-scored.svg)](https://patentprecheck.com/analyze)
[![license](https://img.shields.io/npm/l/@patentprecheck/mcp.svg)](./LICENSE)
[![node](https://img.shields.io/node/v/@patentprecheck/mcp.svg)](https://nodejs.org)

[![Add to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/install-mcp?name=patent-precheck&config=eyJ1cmwiOiJodHRwczovL3BhdGVudHByZWNoZWNrLmNvbS9tY3AifQ==)

[![Patent-PreCheck/patent-precheck-mcp MCP server](https://glama.ai/mcp/servers/Patent-PreCheck/patent-precheck-mcp/badges/card.svg)](https://glama.ai/mcp/servers/Patent-PreCheck/patent-precheck-mcp)
[![Patent-PreCheck/patent-precheck-mcp MCP server](https://glama.ai/mcp/servers/Patent-PreCheck/patent-precheck-mcp/badges/score.svg)](https://glama.ai/mcp/servers/Patent-PreCheck/patent-precheck-mcp)

Run a prior-art density / risk pre-check on your code from inside your terminal or your AI
coding agent (Cursor, Claude Code, Codex, Antigravity). It wraps the hosted
[Patent PreCheck](https://patentprecheck.com) engine, so **no API keys are
required** — the scoring engine and prior-art corpus stay server-side. A free score
does require your email and consent (see [Email and consent](#email-and-consent)).

> Informational only — not legal advice and not a substitute for a licensed patent attorney.

## What it does

- Scores code or an invention description across the four USPTO statutory pillars
  (§101 eligibility, §102 novelty, §103 non-obviousness, §101 utility) plus a
  separate §112 filing-readiness signal.
- Reports the band (Concerning → Strong), the pillar holding the band back,
  top opportunities to strengthen, and how much prior art was consulted.
- Exposes MCP tools so an agent can score the code it just wrote, inline.

## Install

```sh
# Run directly (no install)
npx -y @patentprecheck/mcp@latest score ./src/widget.ts --allow-dir . --yes \
  --email you@example.com --agree-to-emails

# Or install globally
npm i -g @patentprecheck/mcp@latest
precheck score ./src/widget.ts --allow-dir .
```

In a terminal, `precheck score` asks before it uploads the file and asks for your
email and consent. `--yes` answers only the upload question.

## Email and consent

A free score requires your email. `--agree-to-emails` (or `agree_to_emails: true`
from an agent) means you agree to this:

> I agree to receive my free score by email and occasional updates about the Patent PreCheck platform.
> Your information will never be shared or sold to anyone, at any time, for any reason, except as required by law.
> We never send your disclosure. Unsubscribe anytime. [Privacy](https://patentprecheck.com/privacy) · [Terms](https://patentprecheck.com/terms)

Each score is saved as a report and emailed to you, at most one email every 10 minutes.
Free scores are limited to 5 per email address in total, with daily limits per network.
For scripts and local MCP servers you can set both once:

```sh
export PRECHECK_EMAIL=you@example.com
export PRECHECK_AGREE_TO_EMAILS=yes
```

**Upgrading from 0.4.x:** scoring in 0.4.4 and earlier stops with "requires your email".
Run `npx -y @patentprecheck/mcp@latest`, or restart your agent's MCP server, and add the email options.

## CLI

```sh
# These assume PRECHECK_EMAIL and PRECHECK_AGREE_TO_EMAILS are set (see above)
precheck score ./file.ts --allow-dir . --yes                  # human-readable report
precheck score ./file.ts --allow-dir . --yes --format json    # raw JSON
cat invention.md | precheck score - --yes                     # read from stdin
precheck score ./file.ts --allow-dir . --yes --min-score 60   # exit 4 if below threshold
precheck pillars                           # scoring reference (no network)
precheck review                            # Interactive Code Review signup URL
precheck mcp                               # run as an MCP server over stdio
```

Exit codes: `0` ok · `1` usage · `2` no score, request error or missing email consent · `3` §101 gate not passed ·
`4` below `--min-score`. stdout is clean data; progress/errors go to stderr.

## Use in an AI coding agent

See [`config-examples/`](./config-examples/). **Cold start (recommended):** one click, no Node:

[![Add to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/install-mcp?name=patent-precheck&config=eyJ1cmwiOiJodHRwczovL3BhdGVudHByZWNoZWNrLmNvbS9tY3AifQ==)

```json
// Cursor — hosted Streamable HTTP (no install)
{ "mcpServers": { "patent-precheck": { "url": "https://patentprecheck.com/mcp" } } }
```

```sh
# Claude Code (local stdio; needs Node)
claude mcp add patent-precheck -- npx -y @patentprecheck/mcp@latest mcp
```

```json
// Cursor — local stdio when you want the `path` argument (needs Node)
{ "mcpServers": { "patent-precheck": { "command": "npx", "args": ["-y", "@patentprecheck/mcp@latest", "mcp"] } } }
```

The agent asks for your email and consent before the four scoring tools (`precheck_score`,
`precheck_prior_art`, `precheck_rejection_patterns`, `precheck_legal_context`). On the same code and
day they share one free scan. The other tools need no email.

MCP tools: `precheck_score`, `precheck_prior_art`, `precheck_rejection_patterns`, `precheck_legal_context`, `precheck_pillars`, `precheck_start_review`, `precheck_search_corpus`, `precheck_cpc_suggest`, `precheck_session_status`, `precheck_deliverables`, `precheck_lookup_patent`, `precheck_compare_to_patent`.

The server is published to the [official MCP Registry](https://registry.modelcontextprotocol.io)
(`io.github.Patent-PreCheck/patent-precheck`), so MCP-aware clients can discover it directly.

### Hosted endpoint (no install)

```
https://patentprecheck.com/mcp
```

Same **12 tools** and the same scoring engine. The hosted variant takes invention
text inline via `code` (it never reads files from your machine — use the local
`npx` server above if you want the `path` argument).

**Quick try in Cursor (no install):** click **Add to Cursor** above, or copy
`config-examples/cursor-mcp-hosted.json` into `.cursor/mcp.json`.

## Why Patent PreCheck vs. other patent MCPs?

USPTO lookup MCPs (50+ tools) answer *"what does patent X say?"* Patent PreCheck answers *"can **this code** be patented?"* — pillar scores, prior-art similarity, rejection patterns, and a path to strengthen before filing. **No USPTO API key**; corpus and keys stay server-side.

## Design-partner badge / CI

Copy-paste kit (badge markdown + public workflow): [`design-partner-kit/`](./design-partner-kit/).
Hosted copies: https://patentprecheck.com/downloads/design-partner-kit/

## Develop from source

```sh
git clone https://github.com/Patent-PreCheck/patent-precheck-mcp.git
cd patent-precheck-mcp
npm install
node bin/precheck.js pillars
echo "a novel rate limiter that ..." | node bin/precheck.js score - --yes --email you@example.com --agree-to-emails
node bin/precheck.js mcp   # stdio server; blocks waiting for an MCP client
```
