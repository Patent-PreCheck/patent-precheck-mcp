# Design-partner kit (public mirror)

Canonical source: `docs/gtm/design-partner-kit/README.md` in the Patent-PreCheck monorepo.

## Install CI (public repos)

```bash
mkdir -p .github/workflows
curl -fsSL -o .github/workflows/patent-precheck.yml \
  https://patentprecheck.com/downloads/patent-precheck-workflow.yml
```

## README badge

```markdown
[![Patent PreCheck scored](https://patentprecheck.com/img/badges/patent-precheck-scored.svg)](https://patentprecheck.com/analyze)
```

## Full docs

- https://patentprecheck.com/integrations#github-actions
- https://patentprecheck.com/downloads/github-action-badge.md

Org composite `@v1` is a floating major tag on the private monorepo. Prefer the public npx workflow above until you have monorepo access **and** the tag has been moved to the consent-flag action.
