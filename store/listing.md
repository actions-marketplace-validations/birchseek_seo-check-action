# GitHub Marketplace

Rules checked on 2026-12-27: a public repository, one `action.yml` at the root, a name that no other
action, category or account has, two-factor authentication, and the Marketplace Developer Agreement
accepted by the owner of the organization `birchseek`.

| Field | Text |
| --- | --- |
| Name (`action.yml`) | SEO check for Markdown posts |
| Description (`action.yml`) | Checks the Markdown and MDX posts of a pull request for title width, description, headings, alt texts, links and figures with no source. |
| Icon and color (`action.yml`) | search, green |
| Primary category | Code quality |
| Secondary category | Continuous integration |
| Release tag | `v1.0.0` |
| Release title | v1.0.0 |
| Release notes | The first release. It checks posts for title width, description, headings, alt texts, links and figures with no source, and writes annotations and a job summary. |
| Support | contact@birchseek.com, https://github.com/birchseek/seo-check-action/issues |

## Steps

1. Build with the published checks: `npm install && npm run build && npm test`. Commit
   `package-lock.json` and `dist/`.
2. Open https://github.com/birchseek/seo-check-action/releases/new. Accept the agreement at the first
   release, and select **Publish this Action to the GitHub Marketplace**.
3. Choose the categories, set the tag `v1.0.0`, and publish.
4. Move the tag that the README uses: `git tag -f v1 v1.0.0 && git push -f origin v1`.
