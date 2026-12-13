# Shared free Heritage layer

## Implementation

`js/heritage-layers.js` is the shared implementation for every selected country.
All four switches start off; nothing fetches a style or an archive until enabled.
Romania keeps its existing archaeological/protected-area layers in `map-app.js`
and gets only Wikidata, OSM destroyed and damaged, and OSM. The inventory switch
is hidden, and its filter is unconditionally false, for both RO and ROU.

The main application is Leaflet. A transparent, non-interactive MapLibre GL
canvas follows its centre, zoom and rotation. PMTiles 4.5.0 is pinned in
`package.json`; `js/pmtiles.js` is the npm package's browser distribution, served
locally to avoid another CDN dependency. To refresh it after installing the
pinned dependencies:

```sh
cp node_modules/pmtiles/dist/pmtiles.js js/pmtiles.js
```

MapLibre registers `pmtiles.Protocol().tile` using `addProtocol`. Each of the
four point archives has exactly one vector source. Only the public Supabase
bucket is used for styles and archive URLs. Original source URLs are **not**
passed to MapLibre: the source is rebuilt with the explicit Supabase URL.
The fetched paint, layout, original filter and attribution are retained.
Source-layer IDs are taken from the fetched styles (confirmed by reading all
four styles: sources, wikidata, damage, osm). Optional shape archives are not
implemented in this version.

### Country restriction

* Inventory: uppercase `country` is compared to ISO3, including mixed-case
  values such as `DEu`. ISO2/ISO3 mapping is in `data/iso-country-codes.json`
  (from the MIT-licensed i18n-iso-countries 7.14.0 codes table).
* Other sources: bbox `within`, then country-polygon `within`. These filters
  operate on features, not the viewport. The polygon is the existing local
  world-atlas 50m country geometry, exposed through
  `DetectLabGlobeGate.getCountryFeature()`, before display simplification.
  This does not claim cadastral/legal boundary precision beyond that dataset.
* Existing style filters are combined with the restriction using `all`.
* No selection or unavailable boundary: false filter, never a global fallback.
* Country events update every installed GL layer immediately; delayed style
  responses use the **current** country, not the country that started loading.
* Independent switches survive country changes, but are not persisted across
  page reloads. An inventory switch previously enabled abroad remains hidden
  and cannot draw in Romania.

Attribution is shown in the main map's existing attribution control while a
sublayer is active. Clicking a rendered point opens an escaped Leaflet popup;
JSON `props` are expanded, including inventory `licence` and `licence_class`.
Style errors and source-specific tile errors appear under the corresponding
switch. There is no subscription/premium condition on these switches.

## Removal of old sources

The old UK module/group, Albanian Heritage controller/group and associated
backend/Netlify endpoint are removed. Denmark's Heritage catalogue entries and
old WFS endpoint are removed. Finnish protected/archaeological/local Heritage
entries are replaced by the shared layer; terrain and cadastral entries remain.
The Denmark/Finland backend config mirrors have been regenerated. Generic
country-layer renderers remain for their non-Heritage layers. Paid layer
definitions and the Romanian national-layer implementation are unchanged.

The service-worker shell and affected asset URLs are versioned for this change.

## Verification

Passing locally:

```sh
npm ci
npm run test:heritage
node test-country-layer-filter.js
node test-country-outline-zoom.js
node tools/sync-danish-config.mjs --check
node tools/sync-finland-config.mjs --check
```

The shared-layer test uses the real MapLibre style-expression evaluator and
real local country polygons, with mocked style/network/GL installation. It
covers DE/FR/RO at four zooms, cross-country point rejection, live country
changes, a delayed style response, holes, concave boundaries, absent geometry,
no country, Romanian exclusion, source reuse, style preservation and attribution.
It is **not** a rendered-feature test on the real archives.

### Still required before accepting production data

The sandbox cannot establish HTTPS to the public Supabase host (`ECONNRESET`
before TLS). Reading the four JSON styles via the web tool succeeded, but
binary tile inspection and the real rendered-feature acceptance matrix could
not be completed here. Do not mark those acceptance checks as passed.

Run from an environment with access to the bucket:

```sh
# Partial archive reads; prints tile property samples and checks source-layer/schema.
npm run test:heritage:tiles

# Real Chromium + real styles/PMTiles, no account/backend required.
npx playwright install chromium
npm run test:heritage:live
```

The live audit serves a temporary fixture using the production Heritage module,
Leaflet/MapLibre and the existing country atlas. It enables all switches,
switches DE → FR → RO without clearing their state, pans to all three capitals
and changes zoom. It inspects `queryRenderedFeatures`, checks country membership
independently with point-in-polygon, samples `querySourceFeatures` properties,
requires nonempty samples per allowed country/sublayer, verifies zero features
without a country, and checks Supabase-only HTTP 206/Range archive requests.
`CHROMIUM_EXECUTABLE` can point to an already installed Chromium.

Historical UK/ASIG/Danish/Finnish tests that assert the removed Heritage-specific
APIs/catalogue entries describe the superseded implementation and need migration;
they are not included in the passing commands above. No full repository test
suite pass is claimed.

## Native-language and English labels

`js/heritage-i18n.js` contains the group/inventory/damage labels and explicit
native-language mappings for all 50 countries in the picker. Multilingual
countries retain their official-language variants; identical variants are
deduplicated. Brand names **OSM** and **Wikidata** remain unchanged.

Both native and English names are available in each row: with the English UI,
English is primary and native text is secondary; otherwise the selected
country's native text is primary and English is secondary. Identical text is
shown only once. Country changes and `detectlab:langchange` refresh the labels
without reloading styles/tiles, rebuilding toggles or altering country filters.
The Romanian exclusion still applies regardless of label language.

`npm run test:heritage` also checks coverage for every picker country,
English/native switching, invariant OSM, and versioned asset/precache wiring.
