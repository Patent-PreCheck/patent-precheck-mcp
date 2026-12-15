---
name: patent-precheck
description: Score code for prior-art density and risk with Patent PreCheck. Use when the user asks "can this be patented?", wants a novelty/§101/§102/§103 check, or wants to know if an invention or codebase is filing-ready.
---

# Patent PreCheck — AI agent usage guide

`precheck` scores source code or an invention description against the four USPTO
statutory pillars and reports filing readiness. It calls the hosted
Patent PreCheck engine over HTTP — no local keys required.

**Consent first.** Before any upload, show the user the filename and size and
wait for an explicit yes. Then call the tool with `confirm_upload: true`.
File reads require `allow_dir` (or `PRECHECK_ALLOW_DIR`). Common key patterns
are stripped before transmission.

## When to use

- The user asks whether code/an invention "can be patented", is "novel", "non-obvious",
  "eligible (§101)", or "ready to file (§112)".
- The user wants a quick prior-art density / risk profile before talking to an attorney.

## MCP tools

| Tool | Purpose |
|------|---------|
| `precheck_score` | Score `code` (or a local `path`) for prior-art density / risk. Requires `confirm_upload` after the user sees filename + size. |
| `precheck_prior_art` | Top prior-art matches with titles, sources, similarity scores, and URLs. |
| `precheck_rejection_patterns` | Examination-risk preview — similar office-action / abandonment patterns and primary statutory basis. |
| `precheck_legal_context` | Short snippet of current US software-patent legal guidance (CAFC / USPTO / Alice). |
| `precheck_pillars` | Reference: the five pillars (statutes + weights) and band rules. Use to explain a score. No network. |
| `precheck_start_review` | URL to start an Interactive Code Review. Optional user-supplied access code, `report_id`, `email`. |
| `precheck_search_corpus` | Fast semantic search against the 2,200,000+ prior-art corpus (no LLM scoring). Cheaper when you only need references. |
| `precheck_cpc_suggest` | Offline CPC classification hints. Single-keyword matches are **not** high confidence. |
| `precheck_session_status` | Status for an active Interactive Code Review. Requires `report_id` + `session_key` from the access email. |
| `precheck_deliverables` | Download URLs for finalized ICR deliverables. Send `session_key` as header `x-session-key` — never in a query string. |
| `precheck_lookup_patent` | Resolve a US patent/application id (e.g. `US1234567B2`) via USPTO ODP + optional corpus join. |
| `precheck_compare_to_patent` | Compare invention text to a known patent — embedding similarity + prior-art risk analysis. |

## Suggested agent workflow

1. Show filename + size; get user yes
2. `precheck_score` with `confirm_upload: true` — pillar scores + band
3. `precheck_prior_art` — cite the closest references (draft IDS list)
4. `precheck_rejection_patterns` — prosecution-risk preview
5. `precheck_legal_context` — current law context
6. `precheck_compare_to_patent` when the user names a specific patent to differentiate against
7. `precheck_start_review` only when the user already has an access code they want to use

- Pass the relevant code as `code`, or a file path as `path` plus `allow_dir`. Prefer the specific
  module/function the user is asking about over an entire repo — focused input scores better.
- Optional `filename` improves language/context detection.
- Default `tier` is `free`. Free scans are limited to 5 per email address in total (they never
  reset); anonymous callers get two scans per client before an email is required. A `402`/upgrade
  error means the free allowance is used — offer `precheck_start_review`.

## Interpreting results

- User-facing label is **prior-art density and risk profile** (API field `patentability_score` is unchanged).
- `band` runs Concerning → Building → Promising → Strong (filing: Not ready → Building → Close to ready → Ready).
- Bands enforce **per-pillar floors**, not just the weighted average: a composite of 82
  with one pillar at 55 is **not** Strong. `band_held_back_by` names the limiting pillar.
- Coaching: thicken the technical description. **No new matter after filing.**
- This is not freedom-to-operate / clearance. If they self-file, remind them of the duty of disclosure
  and that the draft IDS is a working list, not a filed Form 892.
- Human-conception / AI-assistance fields do not determine inventorship.

Always explain the limiting pillar and one or two concrete opportunities, and remind
the user this is an informational tool, not legal advice.

Free vs paid retention is printed with every score: free uploads are not stored; paid
sessions keep text for 30 days then delete; submissions are not used to train models.
