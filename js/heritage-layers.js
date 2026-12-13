/* Shared free Heritage catalogue. PMTiles are range-read; never fetched as blobs. */
(function (window, document) {
    'use strict';
    var BASE = 'https://dacboefvooxgsngxkavx.supabase.co/storage/v1/object/public/Heritage/';
    var definitions = [
        ['inventories', 'National and regional inventories', 'sources-all.pmtiles', 'inventory-snapshots.style.json', 'National and regional heritage registers (per record: institution, licence)'],
        ['wikidata', 'Wikidata', 'wikidata-heritage.pmtiles', 'wikidata-heritage.style.json', '© Wikidata contributors (CC0-1.0)'],
        ['damage', 'OSM destroyed and damaged', 'osm-damage-planet.pmtiles', 'osm-damage-planet.style.json', '© OpenStreetMap contributors (ODbL-1.0)'],
        ['osm', 'OSM', 'osm-heritage-planet.pmtiles', 'osm-heritage-planet.style.json', '© OpenStreetMap contributors (ODbL-1.0)']
    ];
    var NONE = ['==', ['literal', 1], 0];
    var entries = {}, country = null, feature = null, isoCodes = {}, map, gl, ready, container;
    definitions.forEach(function (d) { entries[d[0]] = { id: d[0], title: d[1], file: d[2], style: d[3], attribution: d[4], enabled: false, layers: [], status: 'off' }; });
    function refreshLabels() {
        var lang = typeof window._currentLang === 'function' ? window._currentLang() :
            (document.documentElement && document.documentElement.lang || 'en');
        var englishFirst = String(lang).toLowerCase().split('-')[0] === 'en';
        var i18n = window.DetectLabHeritageI18n;
        function update(id, primary, secondary) {
            var copy = i18n ? i18n.text(country, id, englishFirst) :
                { primary: id === 'group' ? 'Heritage' : entries[id].title, secondary: '' };
            if (primary) primary.textContent = copy.primary;
            if (secondary) { secondary.textContent = copy.secondary; secondary.hidden = !copy.secondary; secondary.style.display = copy.secondary ? 'block' : 'none'; }
        }
        update('group', document.getElementById('globalHeritageTitle'), document.getElementById('globalHeritageTitleTranslation'));
        Object.keys(entries).forEach(function (id) { update(id, entries[id].titleNode, entries[id].translationNode); });
    }
    function normalize(iso) {
        iso = String(iso || '').toUpperCase();
        if (iso === 'UK') return 'GB';
        if (iso === 'ROU') return 'RO';
        return isoCodes[iso] ? isoCodes[iso][0] : iso;
    }
    function polygonBounds(f) {
        var b = [Infinity, Infinity, -Infinity, -Infinity];
        function visit(c) { if (typeof c[0] === 'number') { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(visit); }
        visit(f.geometry.coordinates);
        return { type: 'Polygon', coordinates: [[[b[0]-1e-7,b[1]-1e-7],[b[2]+1e-7,b[1]-1e-7],[b[2]+1e-7,b[3]+1e-7],[b[0]-1e-7,b[3]+1e-7],[b[0]-1e-7,b[1]-1e-7]]] };
    }
    function countryFilter(id) {
        if (!country || (id === 'inventories' && country === 'RO')) return NONE;
        if (id === 'inventories') {
            var code = isoCodes[country];
            return code ? ['==', ['upcase', ['to-string', ['get', 'country']]], code[1]] : NONE;
        }
        if (!feature || !feature.geometry || !/^(MultiPolygon|Polygon)$/.test(feature.geometry.type)) return NONE;
        return ['all', ['within', polygonBounds(feature)], ['within', feature]];
    }
    function status(e, text) { e.status = text; if (e.statusNode) e.statusNode.textContent = text; }
    function allowed(e) { return !!country && !(country === 'RO' && e.id === 'inventories'); }
    function apply(e) {
        var visible = e.enabled && allowed(e);
        e.layers.forEach(function (l) {
            if (!gl || !gl.getLayer(l.id)) return;
            var filter = countryFilter(e.id);
            gl.setFilter(l.id, l.filter ? ['all', l.filter, filter] : filter);
            gl.setLayoutProperty(l.id, 'visibility', visible ? (l.visibility || 'visible') : 'none');
        });
        if (map && map.attributionControl) {
            if (visible && e.layers.length && !e.attributed) { map.attributionControl.addAttribution(e.credit); e.attributed = true; }
            if ((!visible || !e.layers.length) && e.attributed) { map.attributionControl.removeAttribution(e.credit); e.attributed = false; }
        }
        if (e.row) e.row.hidden = !allowed(e);
        if (e.check) e.check.checked = e.enabled;
    }
    function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
    function ensureMap() {
        if (ready) return ready;
        ready = new Promise(function (resolve, reject) {
            map = window._dlMap;
            if (!map || !window.maplibregl || !window.pmtiles) { reject(new Error('Map unavailable')); return; }
            var protocol = new window.pmtiles.Protocol();
            window.maplibregl.addProtocol('pmtiles', protocol.tile);
            container = document.createElement('div');
            container.style.cssText = 'position:absolute;inset:0;z-index:625;pointer-events:none;';
            map.getContainer().appendChild(container);
            gl = new window.maplibregl.Map({ container: container, style: { version: 8, sources: {}, layers: [] }, interactive: false, attributionControl: false, center: [map.getCenter().lng, map.getCenter().lat], zoom: map.getZoom()-1, renderWorldCopies: false });
            function sync() { gl.resize(); var c = map.getCenter(); gl.jumpTo({ center: [c.lng,c.lat], zoom: map.getZoom()-1, bearing: map.getBearing ? -map.getBearing() : 0, pitch: 0 }); }
            map.on('move zoom resize viewreset rotate', sync);
            gl.once('load', function () { sync(); resolve(); });
            gl.on('error', function (event) {
                definitions.forEach(function (d) { var e = entries[d[0]]; if (event.sourceId === 'heritage-' + e.id) { e.tileError = true; if (e.enabled) status(e, 'error — ' + (event.error && event.error.message || 'tiles unavailable')); } });
            });
            gl.on('sourcedata', function (event) {
                definitions.forEach(function (d) { var e = entries[d[0]]; if (event.sourceId === 'heritage-' + e.id && event.isSourceLoaded && e.enabled && !e.tileError) status(e, 'ready'); });
            });
            map.on('click', function (event) {
                var ids = [];
                Object.keys(entries).forEach(function (id) { var e = entries[id]; if (e.enabled && allowed(e)) e.layers.forEach(function (l) { if (gl.getLayer(l.id)) ids.push(l.id); }); });
                if (!ids.length) return;
                var p = gl.project([event.latlng.lng,event.latlng.lat]);
                var hits = gl.queryRenderedFeatures([[p.x-5,p.y-5],[p.x+5,p.y+5]], { layers: ids });
                if (!hits.length) return;
                var node = document.createElement('div'), props = hits[0].properties || {};
                try { if (typeof props.props === 'string') props = Object.assign({}, props, JSON.parse(props.props)); } catch (_) {}
                Object.keys(props).forEach(function (key) { var line = document.createElement('div'); line.textContent = key + ': ' + (typeof props[key] === 'object' ? JSON.stringify(props[key]) : props[key]); node.appendChild(line); });
                window.L.popup({ maxWidth: 360, maxHeight: 300 }).setLatLng(event.latlng).setContent(node).openOn(map);
            });
        }).catch(function (error) { ready = null; throw error; });
        return ready;
    }
    function load(e) {
        if (e.pending) return e.pending;
        if (e.layers.length) { status(e, e.enabled ? 'ready' : 'off'); return Promise.resolve(); }
        status(e, 'loading');
        e.pending = Promise.all([ensureMap(), getJSON(BASE + e.style)]).then(function (result) {
            var style = result[1], sourceId = 'heritage-' + e.id;
            var source = Object.values(style.sources || {}).find(function (s) { return s.type === 'vector'; });
            if (!source) throw new Error('Missing vector source');
            var credits = [e.attribution, source.attribution].filter(Boolean);
            e.credit = credits.filter(function (v, i) { return credits.indexOf(v) === i; }).join(' · ');
            // Do not trust remote URLs, tiles or nested source options. Exactly one source per archive.
            if (!gl.getSource(sourceId)) gl.addSource(sourceId, { type: 'vector', url: 'pmtiles://' + BASE + e.file, attribution: e.credit });
            (style.layers || []).filter(function (l) { return !!l['source-layer']; }).forEach(function (l, i) {
                var copy = JSON.parse(JSON.stringify(l));
                copy.id = sourceId + '-' + i; copy.source = sourceId;
                var original = { id: copy.id, filter: copy.filter, visibility: copy.layout && copy.layout.visibility };
                copy.filter = original.filter ? ['all', original.filter, countryFilter(e.id)] : countryFilter(e.id);
                copy.layout = Object.assign({}, copy.layout, { visibility: e.enabled && allowed(e) ? (original.visibility || 'visible') : 'none' });
                gl.addLayer(copy); e.layers.push(original);
            });
            if (!e.layers.length) throw new Error('Style contains no vector layers');
            apply(e); status(e, e.enabled ? 'loading tiles' : 'off');
        }).catch(function (error) { status(e, 'error — ' + error.message); }).finally(function () { e.pending = null; });
        return e.pending;
    }
    function setEnabled(id, enabled) {
        var e = entries[id]; if (!e) return Promise.resolve();
        e.enabled = !!enabled; if (enabled) e.tileError = false; apply(e);
        if (!enabled) { status(e, 'off'); return Promise.resolve(); }
        if (!allowed(e)) return Promise.resolve();
        return load(e);
    }
    function select(iso) {
        country = normalize(iso); feature = null;
        refreshLabels();
        // Fail closed synchronously before resolving new geometry or starting any network request.
        Object.keys(entries).forEach(function (id) { apply(entries[id]); });
        var gate = window.DetectLabGlobeGate;
        feature = country && gate && gate.getCountryFeature ? gate.getCountryFeature(country) : null;
        var row = document.getElementById('globalHeritageRow'); if (row) row.hidden = !country;
        Object.keys(entries).forEach(function (id) { var e = entries[id]; apply(e); if (e.enabled && allowed(e)) load(e); });
        if (country && !feature && gate && gate.prefetch) {
            var requested = country;
            Promise.resolve(gate.prefetch()).then(function () {
                if (country !== requested) return;
                feature = gate.getCountryFeature(requested);
                Object.keys(entries).forEach(function (id) { apply(entries[id]); });
            }).catch(function () {});
        }
    }
    function mount() {
        var parent = document.getElementById('globalHeritageSubLayers'); if (!parent) return;
        definitions.forEach(function (d) {
            var e = entries[d[0]], row = document.createElement('div'), label = document.createElement('label'), check = document.createElement('input'), text = document.createElement('span'), state = document.createElement('small');
            row.style.cssText = 'padding:7px 0;'; label.style.cssText = 'display:flex;gap:8px;align-items:center;';
            check.type = 'checkbox'; check.addEventListener('change', function () { setEnabled(e.id, check.checked); });
            var primary = document.createElement('span'), secondary = document.createElement('small');
            secondary.style.cssText = 'display:block;opacity:.7;font-size:.8em;';
            text.appendChild(primary); text.appendChild(secondary);
            e.titleNode = primary; e.translationNode = secondary;
            state.setAttribute('role','status'); state.style.cssText = 'display:block;opacity:.7;margin-left:22px';
            label.appendChild(check); label.appendChild(text); row.appendChild(label); row.appendChild(state); parent.appendChild(row);
            e.row = row; e.check = check; e.statusNode = state; status(e, 'off');
        });
        select(window._detectlabSelectedCountry);
        getJSON('data/iso-country-codes.json').then(function (codes) { codes.forEach(function (c) { isoCodes[c[0]] = c; isoCodes[c[1]] = c; }); select(window._detectlabSelectedCountry); }).catch(function () { entries.inventories.statusNode.textContent = 'error — country codes unavailable'; });
    }
    document.addEventListener('detectlab:langchange', refreshLabels);
    document.addEventListener('detectlab:country-selected', function (event) { select(event.detail && event.detail.iso); });
    window.DetectLabHeritage = { entries: entries, setEnabled: setEnabled, selectCountry: select, countryFilter: countryFilter, getMap: function () { return gl; } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
}(window, document));
