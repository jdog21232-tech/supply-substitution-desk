# Live site check evidence

T07 and T08 output from the four live sites. Files are stored here, not under `internal/`, because `tools/scan-public.mjs` rejects any tracked path under `internal/`.

Upstream checker: a fresh clone of https://github.com/cognizant-ai-labs/agentic-web on the default branch `main`.

Commit used: `7d00d2bb923befe3646601a513a8fcd0c816bb74`

No AI provider key was set. The conformance checker skipped the real model request and still reported `Result: PASS` for each site.

## T07 conformance

From the upstream clone root:

```shell
node conformance/check_site.mjs https://supply-substitution-desk.onrender.com/
node conformance/check_site.mjs https://sample-supplier-a.onrender.com/
node conformance/check_site.mjs https://sample-supplier-b.onrender.com/
node conformance/check_site.mjs https://sample-supplier-c.onrender.com/
```

| Site | Evidence | Result |
| --- | --- | --- |
| Desk | `t07-desk.txt` | PASS |
| Sample Supplier A | `t07-supplier-a.txt` | PASS |
| Sample Supplier B | `t07-supplier-b.txt` | PASS |
| Sample Supplier C | `t07-supplier-c.txt` | PASS |

The runner that produced these files resolved the live hostnames into `198.18.0.0/15`. The checker treats that range as non-public and refused the first attempt with `S1 site.url`. The saved runs used the public addresses of those same hostnames. The checker scripts were not changed.

## T08 partner check

From the same upstream clone:

```shell
node skills/agentify-website/scripts/check_partner.mjs https://sample-supplier-a.onrender.com/supplier_a --origin https://supply-substitution-desk.onrender.com
node skills/agentify-website/scripts/check_partner.mjs https://sample-supplier-b.onrender.com/supplier_b --origin https://supply-substitution-desk.onrender.com
node skills/agentify-website/scripts/check_partner.mjs https://sample-supplier-c.onrender.com/supplier_c --origin https://supply-substitution-desk.onrender.com
```

| Supplier | Evidence | Result |
| --- | --- | --- |
| Sample Supplier A | `t08-supplier-a.txt` | no errors; bridge lists `quote_by_spec` |
| Sample Supplier B | `t08-supplier-b.txt` | no errors; bridge lists `quote_by_spec` |
| Sample Supplier C | `t08-supplier-c.txt` | no errors; bridge lists `quote_by_spec` |

Each live supplier bridge currently lists `quote_by_spec` with caller origin `*`. `hold_item` is not on those bridges yet.
