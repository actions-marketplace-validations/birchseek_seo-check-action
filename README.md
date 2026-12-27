# SEO check for Markdown posts

Checks the Markdown and MDX posts of a pull request. It writes each finding on its line in the pull
request, and a table in the job summary. It needs no account, and it sends nothing except the
request to GitHub for the list of changed files.

```yaml
name: SEO check
on: pull_request
permissions:
  contents: read
  pull-requests: read
jobs:
  seo:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: birchseek/seo-check-action@v1
        with:
          title-suffix: " | Acme"
```

## What it finds

| Rule | Severity | Finds |
| --- | --- | --- |
| `title-missing` | error | no title |
| `title-width` | warning | a title that Google cuts, wider than 600 px in the font of its results |
| `description-missing` | error | no meta description |
| `description-width` | warning | a description wider than 990 px |
| `description-short` | notice | a description narrower than 330 px |
| `h1-missing` | error | no main heading |
| `h1-multiple` | error | more than one main heading |
| `heading-empty` | warning | a heading with no text |
| `heading-order` | warning | a level that is left out, for example an h4 after an h2 |
| `image-alt` | error | an image with no alt text. `<img alt="">` marks a decorative one and passes |
| `link-broken` | error | a relative link or image whose file is not in the repository, or a `#fragment` with no heading |
| `figure-source` | warning | a figure in a paragraph with no link to another site and no footnote |

Google publishes no pixel limits, so 600 and 990 are working figures. `figure-source` does not check
that a figure is correct. The action cannot know the addresses of your site, so it does not check
links such as `/about/`.

## Inputs

| Input | Default | |
| --- | --- | --- |
| `paths` | files with frontmatter | the posts to check, as globs, one on each line |
| `exclude` | | files to leave out, as globs |
| `files` | `changed` | `changed` for the files of the pull request, `all` for each file |
| `fail-on` | `error` | the lowest severity that fails the check: `error`, `warning`, `notice` or `never` |
| `rules` | | other severities, one on each line: `figure-source: off` |
| `title-suffix` | | text that your site adds to each title. It counts toward the width |
| `title-is-h1` | | `true` when your site prints the title as the h1, `false` when it does not |
| `title-fields` | `title` and common SEO fields | the frontmatter fields with the title, best first |
| `description-fields` | `description` and common SEO fields | the same for the description. A dot goes into an object: `seo.description` |
| `site` | | the address of your site. A link to it is not a source |
| `token` | the token of the job | reads the list of changed files |

The outputs `errors`, `warnings` and `notices` have the numbers of findings.

```yaml
- uses: birchseek/seo-check-action@v1
  with:
    files: all
    paths: |
      content/blog/**/*.md
      content/guides/**/*.mdx
    fail-on: warning
    rules: |
      description-short: off
      figure-source: error
```

The checks are in the npm package
[`@birchseek/checks`](https://github.com/birchseek/integrations/tree/main/checks).

Made by [BirchSeek](https://birchseek.com), which writes SEO articles and checks each claim against
its source. MIT license.
