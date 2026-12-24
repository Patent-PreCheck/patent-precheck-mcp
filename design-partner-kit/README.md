# Design-partner kit

## Install CI (public repos)

```bash
mkdir -p .github/workflows
curl -fsSL -o .github/workflows/patent-precheck.yml \
  https://patentprecheck.com/downloads/patent-precheck-workflow.yml
```

Then set the repository variables `PRECHECK_EMAIL` (your email) and `PRECHECK_AGREE_TO_EMAILS` (`yes`, if you agree to the [consent wording](https://patentprecheck.com/integrations#email-consent)). Each email gets 5 free scores in total.

## README badge

```markdown
[![Patent PreCheck scored](https://patentprecheck.com/img/badges/patent-precheck-scored.svg)](https://patentprecheck.com/analyze)
```

## Full docs

- https://patentprecheck.com/integrations#github-actions
- https://patentprecheck.com/downloads/github-action-badge.md
