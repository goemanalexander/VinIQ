# Cellar diary and price refresh — data safety

This release needs no SQL/schema migration. The existing JSON snapshot gets optional
`occurredOn` and `tastingIndex` fields on newly appended events and the additive
`tasted` event type. Original registration timestamps, old events, notes,
acquisitions, wine IDs and bottle IDs are retained. Historical acquisitions with
unknown dates stay unknown. Legacy tasting notes are displayed as derived entries;
linked new events prevent duplicates without rewriting those notes.

Before the first mutation in the new workflows, the exact previous browser snapshot
is saved once as `viniq-before-diary-v1`. Failure to save either the backup or the
new snapshot leaves in-memory stock unchanged. Existing authenticated cloud sync
continues using its revision-based conflict protection; no deployment-time writes
or production data changes are performed.

Rollback: redeploy the preceding application commit. Its permissive snapshot
reader preserves the optional fields and events, though it does not display the
new diary/date features. No data restoration is required. If a data-level recovery
is ever necessary, export the current snapshot first, inspect the saved backup,
and use the existing explicit import/sync conflict workflow. Never automatically
restore an old backup over newer stock or cloud edits.

Price refresh only reads existing product source URLs for wines in stock. It
requires authentication and same-origin requests. It does not depend on paid API
keys or scrape search result snippets. Each product page must supply an unambiguous
EUR offer for the exact producer/name, vintage and bottle size. Missing sources,
blocked pages, ambiguous identity/size, bundles, expired prices or unavailable
offers leave both the old value and lookup timestamp untouched. The result lists
unrefreshed wines, including wines that have no source. This does not discover new
sources or guarantee Vivino coverage. A successful price is appended to the
current local snapshot, never to the stale snapshot from before the request.

Outbound HTTPS requests validate each redirect and pin a public IPv4 DNS result,
reject credentials/private addresses/custom ports, transfer no user cookies, and
have time and size limits. Product HTML is parsed as data; scripts are never run.

Verification uses synthetic browser-local snapshots and mocked price responses.
The test server explicitly clears real auth/data API endpoints. No tests use
production data or credentials. Tests cover legacy history projection, date order,
filters, backdated actions, reload persistence, backup preservation, private guest
view, price identity and rejection rules, unsafe URLs, partial price-refresh
results, unchanged failed prices, stock/history preservation and route auth.
