/* ══════════════════════════════════════════════════════════════════════════
 * DetectLab — Finland (heritage · cadastral · terrain) data layers · THE CONFIG
 * ──────────────────────────────────────────────────────────────────────────
 * Every Finnish layer the map can draw is described HERE and nowhere else.
 * js/finland-layers.js renders the panel rows, builds the Leaflet layers and
 * runs every request from this list; adding, removing, re-labelling or
 * re-zoom-limiting a layer is a change to this file only — no map code has to
 * be touched. js/layer-registry.js mirrors the enabled entries (ids
 * `finland.<id>`) into the shared catalogue for the diagnostics, the 3D
 * status report and the offline audit (tools/audit-wms-layers.mjs).
 *
 * Sources (all verified live on 2026-10-17 unless a `status` says otherwise —
 * see FINLAND_LAYERS.md for the full verification report):
 *
 *   Maanmittauslaitos (MML, National Land Survey of Finland)
 *     • WMTS rasters on the ETRS-TM35FIN TileMatrixSet (EPSG:3067, origin
 *       −548576 8388608, resolutions 8192/2^level, 256 px tiles, levels 0–15).
 *       The brief's karttamoottori tile URLs answer "Forbidden" to every
 *       non-browser client tested (2026-10-17); the browser path is tried
 *       first and a same-origin proxy fallback follows.
 *     • HKP cadastral service — GetLayerTile returns MAPBOX VECTOR TILES
 *       (protobuf, not rasters!) on the same TM35FIN grid, x=TileCol,
 *       y=TileRow, z=TileMatrix. Decoded and reprojected client-side.
 *     • The documented, API-key equivalent of the WMTS is
 *       https://avoin-karttakuva.maanmittauslaitos.fi/avoin/wmts/1.0.0/… with
 *       a free self-service key (env MML_API_KEY on the proxy, never here).
 *
 *   Museovirasto (Finnish Heritage Agency) — kartta.museoverkko.fi (an Oskari
 *     app). The public vector route is
 *       /action?action_route=GetWFSFeatures&id=<layer id>&srs=EPSG:4326&bbox=…
 *     which returns GeoJSON (srs=EPSG:4326 confirmed live; the default is
 *     EPSG:3067 metres). The id→table map below was probed layer by layer:
 *     the 24 Muinaisjäännösrekisteri tables sit in blocks of three
 *     (pisteet / alakohteet / alueet). 18 of the 24 are public; the
 *     havaintokohteet and muut kulttuuriperintökohteet blocks answer
 *     "User doesn't have permissions" (130, 131, 153, 154) or
 *     "Failed to retrieve features" (132) and are listed as blocked.
 *     Museovirasto's own OGC WFS ("kulttuuriympäristöaineistot") requires a
 *     Museoverkko account, so it is NOT usable on a public site.
 *     GetLayerTile (raster tiles, e.g. maastokartta id=17) currently answers
 *     {"error":"Problematic response from actual service"} / HTTP 500 — the
 *     layer is wired up, degrades visibly and retries.
 *
 *   SYKE (Finnish Environment Institute) — paikkatiedot.ymparisto.fi GeoServer
 *     WMS. Native EPSG:3067, but GetMap in EPSG:3857 is confirmed live, so
 *     every tile is a per-tile GetMap on the map's own projection (the same
 *     pattern as the Albanian and Polish layers). GetFeatureInfo-style popups
 *     are not needed: the two services are paired with live WFS for identify.
 *
 *   Ålands landskapsregering — kartor.regeringen.ax (ArcGIS Server 11.5).
 *     The CSW record da0e5eb9-… points at INSPIRE/ALR_Skyddsomraden (WMS,
 *     layer PS.ProtectedSitesArchaeological, CC BY 4.0, EPSG:3067); the
 *     richer Kulturarv/Fornminnen MapServer (Fornminnen, Skyddsområden,
 *     Maritima fornminnen, Krigstida lämningar) is used instead, via its
 *     REST export endpoint which renders EPSG:3857 tiles directly (verified
 *     live) plus f=geojson queries for the click-to-identify popups.
 *     Åland's monuments are NOT in the mainland Muinaisjäännösrekisteri
 *     (the provincial administration keeps its own register), so this layer
 *     adds features rather than duplicating them.
 *
 *   Supabase-hosted GeoPackages (bucket Harti/Finlanda) — cannot be reached
 *     from this checkout's sandbox, so tools/finland-convert-gpkg.mjs
 *     downloads, inspects, reprojects to EPSG:4326 GeoJSON and (optionally)
 *     uploads them back; the "Local files" group reads those conversions.
 *
 * Field reference (every leaf layer carries all of them, `null` where not
 * applicable, so the shape never changes):
 *   id          stable id; the panel row, the registry entry (`finland.<id>`)
 *              and localStorage all use it
 *   title       { fi, en } — Finnish source name + English label (the panel
 *              shows English; the Finnish original rides along in popups)
 *   kind        'tm35-wmts' | 'wms' | 'wfs' | 'mvt' | 'arcgis' | 'geojson'
 *  group        one of the GROUPS ids below (panel section)
 *  subGroup     optional caption inside a section (SYKE families, register
 *              categories)
 *   …service-specific fields documented inline below
 *   minZoom     below this zoom the row shows a "zoom in" hint and nothing
 *              is requested
 *   maxZoom     how far the map may zoom (browser upscaling beyond
 *              maxNativeZoom / maxNativeLevel)
 *   opacity     initial opacity 0–1 (rasters; the hillshade starts at 0.55)
 *   defaultOn   switched on by the group master switch when the visitor has
 *              not chosen yet — nothing is ever requested before a switch
 *   enabled     false → the row is still listed but marked and never drawn
 *              (blocked / duplicate layers stay documented, never silent)
 *  status       'ok' | 'unverified' | 'blocked' | 'degraded' | 'needs-conversion'
 *              | 'duplicate' — what FINLAND_LAYERS.md reports per layer
 *  statusNote   the honest one-liner shown in the row when status ≠ ok
 *  attribution  REQUIRED credit, rendered in the map attribution while on
 *  description  one-paragraph ⓘ popup text (plain text)
 *  popup        { fields: [[fiKey, enLabel], …], link: {field, label} }
 *  style        vector drawing (color, weight, fill, dash, radius, label)
 * ══════════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
    'use strict';
    var api = factory(root);
    /* Node (the registry mirror, the proxy, the audit tool, the tests) gets
     * the very same object, so a layer can never be described twice. */
    if (typeof module === 'object' && module && module.exports) module.exports = api;
    if (root) {
        root.FINLAND_LAYERS_CONFIG = api;
        root.FINLAND_LAYERS = api;
    }
}(typeof window !== 'undefined' ? window
    : typeof self !== 'undefined' ? self
        : typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';

    /* ── shared credits ─────────────────────────────────────────────────── */

    var CC = 'https://creativecommons.org/licenses/by/4.0/';
    var ATTR = {
        mml: 'Korkeusmalli © <a href="https://www.maanmittauslaitos.fi/en" target="_blank" rel="noopener">' +
            'Maanmittauslaitos</a> (CC BY 4.0)',
        mmlCadastral: 'Kiinteistötietojen karttapalvelu © <a href="https://www.maanmittauslaitos.fi/en" ' +
            'target="_blank" rel="noopener">Maanmittauslaitos</a>',
        museoTopo: 'Maastokartta © <a href="https://www.museovirasto.fi/en" target="_blank" rel="noopener">' +
            'Museovirasto</a>, taustakartta © Maanmittauslaitos',
        museo: 'Data: <a href="https://www.museovirasto.fi/en" target="_blank" rel="noopener">Museovirasto</a>, ' +
            'Muinaisjäännösrekisteri (CC BY 4.0)',
        syke: '© <a href="https://www.syke.fi/en-US" target="_blank" rel="noopener">Suomen ympäristökeskus (SYKE)</a> (CC BY 4.0)',
        aland: '© <a href="https://regeringen.ax/ax-kulturmiljo/" target="_blank" rel="noopener">' +
            'Ålands landskapsregering</a> (CC BY 4.0)',
        local: 'Own data (Supabase-hosted Museovirasto/RKY/VARK conversions)'
    };

    /* Finnish attribute names → English popup labels. One map for every
     * Finnish source (Museovirasto, MML HKP). Kept here so the grouping and
     * the translation live in this file only. */
    var FIELD_LABELS = {
        'Kohdetunnus': 'Site ID',
        'Kohde_ID': 'Site ID',
        'Kohdenimi': 'Name',
        'Kunta': 'Municipality',
        'Tyyppi': 'Type',
        'Alatyyppi': 'Subtype',
        'Ajoitus': 'Dating',
        'Ajoitustarkenne': 'Dating detail',
        'Paikannustapa': 'Positioning method',
        'Paikannustarkkuus': 'Positioning accuracy',
        'Alakohde_nimi': 'Sub-site name',
        'Alakohde_ID': 'Sub-site ID',
        'Kohteen_tiedot': 'Register entry',
        'Luotu': 'Created',
        'Muokattu': 'Modified',
        'Suojeluväline': 'Protection instrument',
        'Suojeluvaline': 'Protection instrument',
        'Suojelun_tila': 'Protection status',
        'Rakennus_nimi': 'Building name',
        'Rakennus_ID': 'Building ID',
        'Selite': 'Note',
        'Toimija': 'Actor',
        'Hanke_ID': 'Project ID',
        'Hankkeen_kohde': 'Project target',
        'Hanke_nimi': 'Project name',
        'Hanke_vuosi': 'Project year',
        'Tutkimuslaji': 'Research type',
        'Alue_tyyppi': 'Area type',
        'Alue_selite': 'Area description',
        'kiinteistotunnus': 'Property ID',
        'kiinteistotunnuksenEsitysmuoto': 'Property ID (display)',
        'kiinteistorajalaji': 'Boundary class',
        'lahdeaineisto': 'Source data',
        'id': 'ID'
    };

    /* Popup field order per source family (Finnish key → English label). */
    var POPUP = {
        register: {
            fields: [
                ['Kohdenimi', 'Name'],
                ['Kohdetunnus', 'Site ID'],
                ['Tyyppi', 'Type'],
                ['Alatyyppi', 'Subtype'],
                ['Ajoitus', 'Dating'],
                ['Ajoitustarkenne', 'Dating detail'],
                ['Paikannustapa', 'Positioning method'],
                ['Paikannustarkkuus', 'Positioning accuracy'],
                ['Alakohde_nimi', 'Sub-site name'],
                ['Kunta', 'Municipality']
            ],
            link: { field: 'Kohteen_tiedot', label: 'KYPPI register entry' }
        },
        subsite: {
            fields: [
                ['Alakohde_nimi', 'Sub-site name'],
                ['Kohdenimi', 'Site name'],
                ['Kohdetunnus', 'Site ID'],
                ['Tyyppi', 'Type'],
                ['Alatyyppi', 'Subtype'],
                ['Alakohde_ID', 'Sub-site ID'],
                ['Kunta', 'Municipality']
            ],
            link: { field: 'Kohteen_tiedot', label: 'KYPPI register entry' }
        },
        building: {
            fields: [
                ['Kohdenimi', 'Name'],
                ['Rakennus_nimi', 'Building name'],
                ['Suojeluväline', 'Protection instrument'],
                ['Suojeluvaline', 'Protection instrument'],
                ['Suojelun_tila', 'Protection status'],
                ['Kohde_ID', 'Site ID'],
                ['Rakennus_ID', 'Building ID'],
                ['Selite', 'Note']
            ],
            link: { field: 'Kohteen_tiedot', label: 'KYPPI register entry' }
        },
        cadastral: {
            fields: [
                ['kiinteistotunnuksenEsitysmuoto', 'Property ID'],
                ['kiinteistotunnus', 'Property ID (national format)'],
                ['kiinteistorajalaji', 'Boundary class'],
                ['lahdeaineisto', 'Source data'],
                ['id', 'ID']
            ],
            link: null
        },
        aland: {
            fields: [
                ['NAMN', 'Name'],
                ['KOMMUN', 'Municipality'],
                ['TYP', 'Type'],
                ['DATERING', 'Dating'],
                ['BESKRIVN', 'Description']
            ],
            link: null
        },
        generic: { fields: [], link: null }
    };

    /* KYPPI (Kulttuuriympäristön palveluikkuna) — the register portal. The
     * features already carry full links in Kohteen_tiedot; this is only the
     * fallback builder for datasets that carry a bare Kohdetunnus. */
    var KYPSI_PORTAL = 'https://www.kyppi.fi/palveluikkuna/mjreki/read/asp/r_default.aspx';

    var CONFIG = {
        version: '20261017-finland-v1',

        /* Country this group belongs to. Drives the country filter (rows are
         * shown when Finland is the selected country) and coverage checks. */
        country: 'FI',
        countryBounds: [[59.45, 19.08], [70.09, 31.59]],   /* mainland + Åland */

        /* Only used by the “Go to Finland” button of the group row. */
        view: { center: [60.171, 24.937], zoom: 10, label: { fi: 'Helsinki', en: 'Helsinki' } },

        /* Panel group row. */
        groupLabel: { fi: 'Suomi · Suomen karttatasot', en: 'Finland · Finnish maps' },
        groupInfo: {
            en: 'Finnish national and heritage layers: Maanmittauslaitos LiDAR hillshade and Museovirasto topographic map ' +
                '(reprojected in the browser from the ETRS-TM35FIN grid), the cadastral map with property IDs (vector tiles, ' +
                'reprojected live), Museovirasto’s ancient-monuments register with its eight categories, protected buildings, ' +
                'SYKE’s nature-conservation / Natura 2000 / specially-protected built-heritage sites, the Åland ancient-monuments ' +
                'register, and locally hosted RKY / VARK datasets. Every source is credited on the map while its layer is on. ' +
                'Location accuracy of the monument register is about ±50 m on average (±15 m for new GPS measurements); ' +
                'point-only sites have no defined extent.',
            fi: 'Suomalaisia kansallisia ja kulttuuriperintötasoja: Maanmittauslaitoksen laserkeilausvinovarjostus ja ' +
                'Museoviraston maastokartta (ETRS-TM35FIN-ruudukosta selaimessa uudelleenprojisoituna), kiinteistökartta ' +
                'kiinteistötunnuksineen (vektorilaatoitusa, reprojisoituna), Museoviraston muinaisjäännösrekisteri kahdeksanineen ' +
                'kohderyhmineen, suojellut rakennukset, SYKEn luonnonsuojelu- / Natura 2000- ja erityislailla suojellut kohteet, ' +
                'Ahvenanmaan muinaisjäännösrekisteri sekä paikallisesti isännöidyt RKY- ja VARK-aineistot.'
        },

        /* ── endpoints (documentation + the machinery's defaults) ─────────── */

        endpoints: {
            /* Rasters in EPSG:3067 on the ETRS-TM35FIN TileMatrixSet. */
            mmlWmts: 'https://karttamoottori.maanmittauslaitos.fi/maasto/wmts/1.0.0',
            /* Official, documented, API-key WMTS (free self-service key):
             * the proxy uses it when MML_API_KEY is configured. */
            mmlOpenWmts: 'https://avoin-karttakuva.maanmittauslaitos.fi/avoin/wmts/1.0.0',
            museoTiles: 'https://kartta.museoverkko.fi/action',
            hkpTiles: 'https://hkp.maanmittauslaitos.fi/hkp/action',
            museoWfs: 'https://kartta.museoverkko.fi/action',
            sykeBuilt: 'https://paikkatiedot.ymparisto.fi/geoserver/syke_rakennussuojelukohteet/wms',
            sykeBuiltWfs: 'https://paikkatiedot.ymparisto.fi/geoserver/syke_rakennussuojelukohteet/wfs',
            sykeInspire: 'https://paikkatiedot.ymparisto.fi/geoserver/inspire_ps/wms',
            sykeInspireWfs: 'https://paikkatiedot.ymparisto.fi/geoserver/inspire_ps/wfs',
            alandRest: 'https://kartor.regeringen.ax/arcgis/rest/services',
            alandWms: 'https://kartor.regeringen.ax/arcgis/services/Kulturarv/Fornminnen/MapServer/WMSServer',
            alandCswRecord: 'https://www.paikkatietohakemisto.fi/geonetwork/srv/fin/csw?elementSetName=full' +
                '&id=da0e5eb9-029a-4d9f-96a6-a7b4a5dc7c3d&outputSchema=http://www.isotc211.org/2005/gmd' +
                '&Request=GetRecordById&service=CSW&version=2.0.2',
            supabase: 'https://dacboefvooxgsngxkavx.supabase.co/storage/v1/object/public/Harti/Finlanda/',
            localBase: 'data/finland/',
            capabilities: {
                sykeBuilt: 'https://paikkatiedot.ymparisto.fi/geoserver/syke_rakennussuojelukohteet/wms?request=GetCapabilities&service=WMS',
                sykeInspire: 'https://paikkatiedot.ymparisto.fi/geoserver/inspire_ps/wms?request=GetCapabilities&service=WMS',
                aland: 'https://kartor.regeringen.ax/arcgis/services/Kulturarv/Fornminnen/MapServer/WMSServer?request=GetCapabilities&service=WMS'
            },
            nativeCrs: 'EPSG:3067',
            nativeTileMatrixSet: 'ETRS-TM35FIN',
            /* The permit-gated official alternative — documented, not used. */
            museoOfficialWfs: 'Museoviraston kulttuuriympäristöaineistot WFS — requires a Museoverkko ' +
                'account / separate permission (paikkatieto@museovirasto.fi); not usable on a public site.'
        },

        /* Same-origin proxy (Netlify function / Express route) used when a
         * direct browser request is blocked (CORS or referrer). Direct is
         * always tried first; the proxy is the fallback, never the default. */
        proxy: {
            path: '/api/geo/finland',
            sources: ['mml-hillshade', 'mml-hillshade-open', 'museo-tile', 'hkp-tile',
                'museo-wfs', 'syke', 'aland', 'aland-query']
        },

        /* ── panel sections ──────────────────────────────────────────────── */

        GROUPS: [
            { id: 'terrain', label: { fi: 'Maasto ja terreeni', en: 'Terrain' } },
            { id: 'cadastral', label: { fi: 'Kiinteistöt', en: 'Cadastral' } }
        ],

        /* The register categories, in the panel order requested by the brief.
 * Each drives a collapsible sub-section with a legend swatch. */
        REGISTER_CATEGORIES: [
            { id: 'kiiteat', table: 'kiinteat_muinaisjaannokset', label: { fi: 'Kiinteät muinaisjäännökset', en: 'Immovable ancient relics' }, color: '#e01b24', note: { en: 'Protected fixed ancient monuments under the Antiquities Act 295/1963. Points for all sites; some also have digitised area delineations; sub-sites carry the site type detail.' } },
            { id: 'mahdolliset', table: 'mahdolliset_muinaisjaannokset', label: { fi: 'Mahdolliset muinaisjäännökset', en: 'Possible ancient relics' }, color: '#f39c1b', note: null },
            { id: 'poistetut', table: 'poistetut_kiinteat_muinaisjaannokset', label: { fi: 'Poistetut kiinteät muinaisjäännökset', en: 'Removed immovable ancient relics' }, color: '#9aa0a6', note: { en: 'Deregistered sites — not protected any more.' } },
            { id: 'loytopaikat', table: 'loytopaikat', label: { fi: 'Löytöpaikat', en: 'Places of discovery' }, color: '#17a2a2', note: null },
            { id: 'havainnot', table: 'havaintokohteet', label: { fi: 'Havaintokohteet', en: 'Observation sites / targets / objects' }, color: '#6b8fb3', blocked: true },
            { id: 'luonnonmuodostumat', table: 'luonnonmuodostumat', label: { fi: 'Luonnonmuodostumat', en: 'Natural formations' }, color: '#3e9e4f', note: null },
            { id: 'muut_kulttuuri', table: 'muut_kulttuuriperintokohteet', label: { fi: 'Muut kulttuuriperintökohteet', en: 'Other cultural heritage sites' }, color: '#b36b4b', blocked: true },
            { id: 'muut', table: 'muut_kohteet', label: { fi: 'Muut kohteet', en: 'Other items / other destinations' }, color: '#8b6fc9', note: { en: 'Wrecks, jetties and other registered items outside the protected categories.' } }
        ],

        providers: {
            mml: 'Maanmittauslaitos (National Land Survey of Finland)',
            museo: 'Museovirasto (Finnish Heritage Agency)',
            syke: 'Suomen ympäristökeskus (SYKE, Finnish Environment Institute)',
            aland: 'Ålands landskapsregering',
            own: 'Own data (Supabase)'
        },

        licence: 'CC BY 4.0 (MML/Museovirasto/SYKE/Åland open data); MML cadastral service terms; own data',

        attribution: 'Data: Museovirasto (CC BY 4.0), Maanmittauslaitos, SYKE, Ålands landskapsregering',

        fieldLabels: FIELD_LABELS,
        popup: POPUP,
        kyppiPortal: KYPSI_PORTAL,

        /** @type {Array} */ layers: [
            {
                /* 1. LiDAR hillshade — Maanmittauslaitos WMTS (EPSG:3067,
                 * ETRS-TM35FIN grid), reprojected per tile on a canvas like
                 * the Danish DHM layer. karttamoottori answers "Forbidden"
                 * to non-browser clients, so: direct tiles first (plain
                 * <img> needs no CORS), proxy fallback after repeated tile
                 * errors, and the proxy switches to the official
                 * avoin-karttakuva WMTS when MML_API_KEY is configured. */
                id: 'mml-hillshade',
                title: { fi: 'Maanmittauslaitos · korkeusmalli_vinovalo (laserkeilaus)', en: 'Finland · MML LiDAR hillshade' },
                kind: 'tm35-wmts',
                group: 'terrain',
                urlTemplate: 'https://karttamoottori.maanmittauslaitos.fi/maasto/wmts/1.0.0/' +
                    'korkeusmalli_vinovalo/default/ETRS-TM35FIN/{z}/{row}/{col}.png',
                proxySrc: 'mml-hillshade',
                openProxySrc: 'mml-hillshade-open',   /* + MML_API_KEY server-side */
                format: 'image/png',
                transparent: true,
                minZoom: 5,
                maxZoom: 20,
                maxNativeLevel: 15,        /* TM35FIN level 15 = 0.25 m/px */
                opacity: 0.55,
                defaultOn: true,
                enabled: true,
                status: 'unverified',
                statusNote: 'karttamoottori answers “Forbidden” to every non-browser client tested; ' +
                    'the browser path is tried first and the same-origin proxy (/api/geo/finland) takes over on errors — ' +
                    'with MML_API_KEY set the proxy uses the official avoin-karttakuva WMTS instead.',
                attribution: ATTR.mml,
                attributionRow: 'Korkeusmalli © Maanmittauslaitos (CC BY 4.0)',
                description: 'Hillshade of the national airborne laser scanning elevation model, streamed live from ' +
                    'Maanmittauslaitos’ WMTS as an overlay (default opacity 55%). The service publishes the national ' +
                    'ETRS-TM35FIN grid (EPSG:3067), not Web Mercator, so every tile is reprojected onto a canvas in the ' +
                    'browser — the relief therefore lines up with the basemap to well under a pixel. Free open data, CC BY 4.0.',
                notes: 'TM35FIN grid; REST template order is {z}/{TileRow}/{TileCol}.'
            },
            {
                /* 2. Topographic map — Museovirasto museoverkko WMTS proxy
                 * (id=17, layer=maastokartta). Captured live from the app,
                 * but the route currently answers HTTP 500 with
                 * {"error":"Problematic response from actual service"} — its
                 * own upstream (MML) is failing for foreign/server requests.
                 * Wired, visibly degraded, retried, proxy-fallbackable. */
                id: 'maastokartta',
                title: { fi: 'Maastokartta (Museoviraston museoverkko)', en: 'Finland · topographic map (maastokartta)' },
                kind: 'tm35-wmts',
                group: 'terrain',
                urlTemplate: 'https://kartta.museoverkko.fi/action?action_route=GetLayerTile&id=17' +
                    '&layer=maastokartta&style=default&tilematrixset=ETRS-TM35FIN&Service=WMTS&Request=GetTile' +
                    '&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={col}&TileRow={row}',
                proxySrc: 'museo-tile',
                format: 'image/png',
                transparent: false,
                minZoom: 5,
                maxZoom: 20,
                maxNativeLevel: 15,
                opacity: 1,
                defaultOn: false,
                enabled: true,
                status: 'degraded',
                statusNote: 'The service answers HTTP 500 (“Problematic response from actual service”) for every ' +
                    'tile tested on 2026-10-17 — its upstream is failing. The layer is fully wired (same TM35FIN ' +
                    'machinery as the hillshade), shows the failure in its row and retries; the /api/geo/finland ' +
                    'proxy takes over automatically when a server-side fetch succeeds.',
                attribution: ATTR.museoTopo,
                attributionRow: 'Maastokartta © Museovirasto; taustakartta © Maanmittauslaitos',
                description: 'Museovirasto’s copy of the Maanmittauslaitos 1:20k/1:50k topographic map, served as ' +
                    'WMTS tiles on the national ETRS-TM35FIN grid and reprojected per tile in the browser like the ' +
                    'LiDAR hillshade. Use it as an alternate base map under the heritage overlays.',
                notes: 'Sample tile: TileMatrix=11&TileCol=991&TileRow=1158 → TM35FIN tile (11, col 991, row 1158) ≈ 64.94 N 26.30 E (Lapland), which is how the grid was confirmed.'
            },
            {
                /* 3. Cadastral boundaries — hkp id=623 returns MVT whose
                 * layers include KiinteistorajanSijaintitiedot (boundary
                 * lines). Drawn onto canvas tiles after reprojecting every
                 * vertex from the TM35FIN tile to the mercator tile. */
                id: 'hkp-rajat',
                title: { fi: 'Kiinteistörajat (MML kiinteistötietojen karttapalvelu)', en: 'Finland · cadastral boundaries' },
                kind: 'mvt',
                group: 'cadastral',
                hkpId: 623,
                layerNames: ['KiinteistorajanSijaintitiedot'],
                style: { color: '#ffd24d', weight: 2, dash: null, fill: false },
                minZoom: 12,
                maxZoom: 20,
                opacity: 1,
                defaultOn: false,
                enabled: true,
                status: 'ok',
                attribution: ATTR.mmlCadastral,
                attributionRow: 'Kiinteistötietojen karttapalvelu © Maanmittauslaitos',
                popup: POPUP.cadastral,
                description: 'Parcel and registered-unit boundary lines from Maanmittauslaitos’ cadastral map service. ' +
                    'The HKP endpoint serves Mapbox Vector Tiles on the ETRS-TM35FIN grid; they are decoded and reprojected ' +
                    'in the browser, so the lines stay crisp at every zoom. Click a parcel for its property identifier.',
                notes: 'Sample tile ?id=623&x=248&y=316&z=9 decodes to protobuf layer KiinteistorajanSijaintitiedot at TM35FIN (9, 248, 316) ≈ 64.8 N 28.0 E.'
            },
            {
                /* 4. Property IDs — hkp id=819 (PalstanSijaintitiedot parcels
                 * + KiinteistotunnuksenSijaintitiedot label points with
                 * kiinteistotunnus / kiinteistotunnuksenEsitysmuoto, e.g.
                 * “630-401-13-0”). Labels only exist at high zoom. */
                id: 'hkp-tunnukset',
                title: { fi: 'Kiinteistötunnukset (rekisteritunnus kartalla)', en: 'Finland · property IDs (labels)' },
                kind: 'mvt',
                group: 'cadastral',
                hkpId: 819,
                layerNames: ['PalstanSijaintitiedot', 'KiinteistotunnuksenSijaintitiedot'],
                labelField: 'kiinteistotunnuksenEsitysmuoto',
                labelFallbackField: 'kiinteistotunnus',
                style: { color: '#ffd24d', weight: 1, fill: true, fillColor: '#ffd24d', fillOpacity: 0.06 },
                labelStyle: { color: '#fff2c4', font: '11px sans-serif', stroke: 'rgba(0,0,0,0.85)' },
                minZoom: 15,
                maxZoom: 20,
                opacity: 1,
                defaultOn: false,
                enabled: true,
                status: 'ok',
                attribution: ATTR.mmlCadastral,
                attributionRow: 'Kiinteistötietojen karttapalvelu © Maanmittauslaitos',
                popup: POPUP.cadastral,
                description: 'Property identifiers (kiinteistotunnus, e.g. 630-401-13-0) drawn on the parcels they ' +
                    'belong to, from the cadastral map service’s vector tiles. The register only labels from high zoom — ' +
                    'the row asks you to zoom in below z15.',
                notes: 'Sample tile ?id=819&x=4019&y=5032&z=13 contains PalstanSijaintitiedot with kiinteistotunnus “63040100130000” and display form “630-401-13-0”.'
            }
        ]
    };

    /* ── helpers the panel, the proxy and the tools all use ─────────────── */

    function byId(id) {
        for (var i = 0; i < CONFIG.layers.length; i++) {
            if (CONFIG.layers[i].id === id) return CONFIG.layers[i];
        }
        return null;
    }

    function enabledLayers() {
        return CONFIG.layers.filter(function (layer) { return layer.enabled !== false; });
    }

    function layersOfKind(kind) {
        return CONFIG.layers.filter(function (layer) { return layer.kind === kind; });
    }

    function layersOfGroup(groupId) {
        return CONFIG.layers.filter(function (layer) { return layer.group === groupId; });
    }

    function subGroupsOf(groupId) {
        var seen = {}, out = [];
        CONFIG.layers.forEach(function (layer) {
            if (layer.group !== groupId || !layer.subGroup) return;
            if (!seen[layer.subGroup]) { seen[layer.subGroup] = true; out.push(layer.subGroup); }
        });
        return out;
    }

    function categoryById(catId) {
        return (CONFIG.REGISTER_CATEGORIES || []).filter(function (c) { return c.id === catId; })[0] || null;
    }

    /* The SYKE WMS endpoints, by the config's service key. */
    function wmsUrl(serviceKey) {
        return CONFIG.endpoints[serviceKey] || null;
    }

    var WMS_SERVICES = {
        sykeBuilt: {
            url: 'https://paikkatiedot.ymparisto.fi/geoserver/syke_rakennussuojelukohteet/wms',
            proxySrc: 'syke',
            attribution: ATTR.syke
        },
        sykeInspire: {
            url: 'https://paikkatiedot.ymparisto.fi/geoserver/inspire_ps/wms',
            proxySrc: 'syke',
            attribution: ATTR.syke
        }
    };

    /* Labels for the collapsible sub-sections inside “Protected sites”. */
    var SUBGROUP_LABELS = {
        built: { fi: 'Rakennusperintö (erityislait) — SYKE', en: 'Built heritage (special legislation) — SYKE' },
        'inspire-nature': { fi: 'Luonnonsuojelu ja erämaat — SYKE INSPIRE', en: 'Nature conservation & wilderness — SYKE INSPIRE' },
        'inspire-natura': { fi: 'Natura 2000 — SYKE INSPIRE', en: 'Natura 2000 — SYKE INSPIRE' },
        'inspire-built': { fi: 'Erityislailla suojellut rakennukset — SYKE INSPIRE', en: 'Specially-protected built heritage — SYKE INSPIRE' },
        rakennusperinto: { fi: 'Suojellut rakennukset — Museoviraston rekisteri', en: 'Protected buildings — Museovirasto register' },
        kiiteat: { fi: 'Kiinteät muinaisjäännökset', en: 'Immovable ancient relics' },
        mahdolliset: { fi: 'Mahdolliset muinaisjäännökset', en: 'Possible ancient relics' },
        poistetut: { fi: 'Poistetut kiinteät muinaisjäännökset', en: 'Removed immovable ancient relics' },
        loytopaikat: { fi: 'Löytöpaikat', en: 'Places of discovery' },
        havainnot: { fi: 'Havaintokohteet', en: 'Observation sites / targets / objects' },
        luonnonmuodostumat: { fi: 'Luonnonmuodostumat', en: 'Natural formations' },
        muut_kulttuuri: { fi: 'Muut kulttuuriperintökohteet', en: 'Other cultural heritage sites' },
        muut: { fi: 'Muut kohteet', en: 'Other items / other destinations' }
    };

    var api = {
        version: CONFIG.version,
        CONFIG: CONFIG,
        layers: CONFIG.layers,
        groups: CONFIG.GROUPS,
        byId: byId,
        enabledLayers: enabledLayers,
        layersOfKind: layersOfKind,
        layersOfGroup: layersOfGroup,
        subGroupsOf: subGroupsOf,
        categoryById: categoryById,
        wmsUrl: wmsUrl,
        WMS_SERVICES: WMS_SERVICES,
        SUBGROUP_LABELS: SUBGROUP_LABELS,
        FIELD_LABELS: FIELD_LABELS,
        REGISTER_CATEGORIES: CONFIG.REGISTER_CATEGORIES,
        endpoints: CONFIG.endpoints,
        attributionParts: ATTR,
        country: CONFIG.country,
        countryBounds: CONFIG.countryBounds,
        view: CONFIG.view,
        groupLabel: CONFIG.groupLabel,
        groupInfo: CONFIG.groupInfo,
        provider: 'Maanmittauslaitos · Museovirasto · SYKE · Ålands landskapsregering',
        licence: CONFIG.licence
    };

    return api;
}));
