# Analytics

> **Status:** Current · **Updated:** 2026-12-31

What reaches PostHog: anonymous page counts from the browser (and, in the
closed edition, anonymous screen counts from its phone app), and nothing else.
No account, no person and no behaviour is tracked.

## 1. Anonymous, from the client only

| Side | Sends | Identity | Why |
| --- | --- | --- | --- |
| The browser (`apps/web/src/lib/analytics.ts`) | `$pageview` only, every URL cut to its path and no page title | None. Cookieless: unique visitors are a daily-salted hash PostHog computes | Nothing is stored in the visitor's browser, so there is no consent banner |
| The closed edition's phone app (its `lib/analytics.ts`, where `premium/` exists) | `$screen` only, named by its route pattern (`/[computerId]/[sessionId]`), never a value in it | None. The client keeps its state in memory, so its anonymous id is new at every launch | Nothing is stored on the phone, matching the browser |
| The server | Nothing | — | What an account does is not tracked |

There are no page leaves, no autocapture, no heatmaps, no dead clicks, no web
vitals, no session recording, no surveys and no identified events. Each is off
in the client's own config and its filter drops any other event, so turning one
on in the PostHog project's settings changes nothing. The server sends nothing to PostHog: it only hands the
key to the pages it serves.

The database is the authority for every outcome. Sign-ups, active teams and
other account counts come from the admin API (`premium/docs/ops/manage-api.md`)
or the instance's own management pages, never from PostHog.

The closed edition's operator console sends nothing.

## 2. Setting up a project

1. Create one PostHog project for the product.
2. In Project settings → Web analytics, switch on **Cookieless server hash
   mode**. Without it PostHog drops every browser event.
3. Put the project's `phc_` key in the server's environment as
   `POSTHOG_KEY` (and `POSTHOG_HOST` for another region than the default). The
   server reads it at run time and writes it into the pages it serves, so the
   browser side needs no build. Leave it unset in development to send nothing.
   The closed edition's phone app takes the same key at its build, from the
   EAS project's `production` environment as `EXPO_PUBLIC_POSTHOG_KEY`; a
   development build never sends.
4. An agent that reads PostHog does so through PostHog's MCP server or
   connector, which whoever runs the agent installs and signs in to with
   access to this project. No PostHog key goes in `docs/ops/`.

## 3. What a page view carries

PostHog's own `$pageview` is the one event. It leaves without a URL's query or
fragment and without the page title (`scrubEvent`), since either can hold a
search or a name somebody gave a thing. So `utm_*` tags on a landing URL are
not in PostHog either.

## 4. Querying

Query through PostHog's MCP server or connector, never with a key from this
repository. It runs HogQL over the `events` table:

```sql
SELECT toDate(timestamp) AS day, count(), count(DISTINCT distinct_id)
FROM events
WHERE event = '$pageview' AND timestamp > now() - INTERVAL 30 DAY
GROUP BY day
ORDER BY day
```

- The hash behind `distinct_id` changes daily, so a week's sum of daily
  visitors overcounts returning ones.
- A query only reads. The connector can do more than query; an agent changes
  nothing in the project that the task did not name.

## 5. Adding an event

Do not, without a decision recorded here first. Tracking what a person or an
account does is a non-goal; a question PostHog's page counts cannot answer is
answered from the database.

## 6. Search indexing, outside product analytics

Before a public URL change, record the previous 28 days of clicks, impressions,
CTR and top queries by language and page in the verified properties. After
deploying, run `node apps/web/scripts/check-indexability.mjs https://your-domain.example`
with the public origin, not a console URL. The check reads the live robots
declaration, sitemap and initial HTML without cookies. A failure means check
the deployed application URL, redirects, build and indexing directives before
submission. It does not measure actual index membership or submit anything.

Submit the same final `/sitemap.xml` URL once in [Google Search Console](https://search.google.com/search-console/)
and [Baidu Search Resource Platform](https://ziyuan.baidu.com/linksubmit/index)
under the verified origin. Check processing status and last read, not just
submission. Baidu's daily submission quota is separate from file capacity.
If it is zero, keep the robots declaration and check eligibility with the site owner.

After a week and again after 28 days, inspect `/`, `/en/`, `/docs/my-dsh`
and `/en/docs/my-dsh` in Google URL Inspection. Compare submitted and indexed
pages, selected canonicals and crawl errors. In Baidu compare the whole site,
`/docs/` and `/en/` directory rules, crawl errors and search queries. Pending
data is not zero. Compare brand and non-brand clicks separately over equal
periods; do not infer index totals from `site:` results.
