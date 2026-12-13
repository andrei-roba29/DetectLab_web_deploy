'use strict';
// Network-free integration/MapLibre-expression tests; not a substitute for the live tile audit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { featureFilter } = require('@maplibre/maplibre-gl-style-spec');
const topojson = require('./js/topojson-client.min.js');
const atlas = JSON.parse(fs.readFileSync('data/countries-50m.json', 'utf8'));
const world = topojson.feature(atlas, atlas.objects.countries).features;
const codes = JSON.parse(fs.readFileSync('data/iso-country-codes.json', 'utf8'));
const selected = { DE: 'Germany', FR: 'France', RO: 'Romania' };
const countries = Object.fromEntries(Object.entries(selected).map(([iso, name]) => [iso, world.find(f => f.properties.name === name)]));
const listeners = {}, nodes = {}, layers = {}, sources = {}, attributions = new Set(), pending = [];
let fetchCount = 0, requested = [], lastCamera;
function node() { return { style: {}, children: [], appendChild(n) { this.children.push(n); }, setAttribute() {}, addEventListener() {} }; }
for (const id of ['globalHeritageRow', 'globalHeritageSubLayers', 'globalHeritageTitle', 'globalHeritageTitleTranslation']) nodes[id] = node();
const leaflet = { getContainer: () => node(), getCenter: () => ({lng:14,lat:48}), getZoom: () => 6, getBearing: () => 20, on() {}, attributionControl: { addAttribution: a => attributions.add(a), removeAttribution: a => attributions.delete(a) } };
class GLMap {
    once(name, cb) { if (name === 'load') Promise.resolve().then(cb); }
    on() {}
    resize() {}
    jumpTo(camera) { lastCamera = camera; }
    getSource(id) { return sources[id]; }
    addSource(id, spec) { assert(!sources[id]); sources[id] = spec; }
    addLayer(spec) { layers[spec.id] = spec; }
    getLayer(id) { return layers[id]; }
    setFilter(id, filter) { layers[id].filter = filter; }
    setLayoutProperty(id, key, value) { layers[id].layout[key] = value; }
}
const document = { readyState: 'complete', createElement: node, getElementById: id => nodes[id], addEventListener(name, cb) { listeners[name] = cb; } };
const window = { _dlMap: leaflet, _detectlabSelectedCountry: null, maplibregl: { Map: GLMap, addProtocol(name, fn) { assert.equal(name, 'pmtiles'); assert.equal(typeof fn, 'function'); } }, pmtiles: { Protocol: class { tile() {} } }, DetectLabGlobeGate: { getCountryFeature: iso => countries[iso] } };
const styles = { 'inventory-snapshots.style.json': 'sources', 'wikidata-heritage.style.json': 'wikidata', 'osm-damage-planet.style.json': 'damage', 'osm-heritage-planet.style.json': 'osm' };
function fetch(url) {
    requested.push(url); fetchCount++;
    if (url.includes('iso-country-codes')) return Promise.resolve({ok:true,json:async()=>codes});
    const sourceLayer = styles[url.split('/').pop()]; assert(sourceLayer);
    return new Promise(resolve => pending.push(() => resolve({ok:true,json:async()=>({version:8,sources:{data:{type:'vector',url:'pmtiles://unused.invalid/data.pmtiles',attribution:'original attribution'}},layers:[{id:'point',type:'circle',source:'data','source-layer':sourceLayer,paint:{'circle-color':'#123456','circle-radius':4},layout:{}}]})})));
}
vm.runInNewContext(fs.readFileSync('js/heritage-i18n.js','utf8'), {window});
vm.runInNewContext(fs.readFileSync('js/heritage-layers.js','utf8'), {window,document,fetch,console});
const api = window.DetectLabHeritage;
const tick = () => new Promise(resolve => setImmediate(resolve));
function evaluate(filter, lng, lat, properties = {}, z = 6) {
    const compiled = featureFilter(JSON.parse(JSON.stringify(filter)), 'layers[0].filter');
    const scale = Math.pow(2,z), x = (lng+180)/360*scale;
    const sin = Math.sin(lat*Math.PI/180), y = (.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*scale;
    const tile = {z,x:Math.floor(x),y:Math.floor(y)};
    return compiled.filter({zoom:z}, {type:1,properties,geometry:[[{x:(x-tile.x)*8192,y:(y-tile.y)*8192}]]}, tile);
}
(async () => {
    await tick();
    assert.equal(fetchCount,1,'only country-code JSON is fetched until enabled');
    assert(Object.values(api.entries).every(e => !e.enabled));
    assert.equal(nodes.globalHeritageRow.hidden,true);
    const i18n = window.DetectLabHeritageI18n;
    const picker = fs.readFileSync('js/globe-country-picker.js', 'utf8');
    const pickerCountries = picker.slice(picker.indexOf('var NAMES = {'), picker.indexOf('// Rough [lng'));
    const supported = [...pickerCountries.matchAll(/^        ([A-Z]{2}):/gm)].map(m => m[1]);
    assert.equal(supported.length,50);
    for (const iso of supported) {
        assert(i18n.countries[iso], 'native locale missing for ' + iso);
        for (const englishFirst of [true,false]) {
            assert.equal(i18n.text(iso,'osm',englishFirst).primary,'OSM');
            assert.equal(i18n.text(iso,'osm',englishFirst).secondary,'');
            assert.equal(i18n.text(iso,'wikidata',englishFirst).primary,'Wikidata');
            for (const id of ['group','inventories','damage']) {
                const copy = i18n.text(iso,id,englishFirst);
                assert(copy.primary.length > 0);
                if (englishFirst) assert.equal(copy.primary, i18n.text('GB',id,true).primary);
            }
        }
    }
    let uiLang = 'ro'; window._currentLang = () => uiLang;
    api.selectCountry('DE');
    assert.equal(api.entries.inventories.titleNode.textContent,'Nationale und regionale Inventare');
    assert.equal(api.entries.inventories.translationNode.textContent,'National and regional inventories');
    assert.equal(nodes.globalHeritageTitle.textContent,'Kulturerbe');
    const fetchesBeforeLanguageChange = fetchCount;
    uiLang = 'en'; listeners['detectlab:langchange']({detail:{lang:'en'}});
    assert.equal(api.entries.inventories.titleNode.textContent,'National and regional inventories');
    assert.equal(api.entries.inventories.translationNode.textContent,'Nationale und regionale Inventare');
    assert.equal(fetchCount,fetchesBeforeLanguageChange,'language changes only update labels');
    assert.equal(api.entries.osm.titleNode.textContent,'OSM');
    assert.equal(api.entries.osm.translationNode.hidden,true);
    uiLang = 'ro'; api.selectCountry('ROU');
    assert.equal(nodes.globalHeritageTitle.textContent,'Patrimoniu');
    assert.equal(api.entries.damage.titleNode.textContent,'OSM — obiective distruse și deteriorate');
    assert.equal(api.entries.inventories.row.hidden,true);
    api.selectCountry('FR');
    assert.equal(nodes.globalHeritageTitle.textContent,'Patrimoine');
    assert.equal(api.entries.inventories.titleNode.textContent,'Inventaires nationaux et régionaux');
    assert(!api.entries.inventories.enabled,'translation does not enable a sublayer');
    const capitals = {DE:[13.405,52.52],FR:[2.3522,48.8566],RO:[26.1025,44.4268]};
    for (const iso of ['DE','FR','RO']) {
        window._detectlabSelectedCountry = iso;
        listeners['detectlab:country-selected']({detail:{iso}});
        assert.equal(Object.values(api.entries).filter(e=>!e.row.hidden).length,iso==='RO'?3:4);
        for (const id of Object.keys(api.entries)) {
            for (const z of [3,6,12,17]) {
                for (const [other,pt] of Object.entries(capitals)) {
                    const should = id==='inventories' ? iso!=='RO' && other===iso : other===iso;
                    const iso3 = codes.find(c=>c[0]===other)[1];
                    assert.equal(evaluate(api.countryFilter(id), ...pt, {country:iso3.toLowerCase()}, z),should,`${id} ${iso} vs ${other} zoom ${z}`);
                }
            }
        }
    }
    api.selectCountry('DE');
    const loading = api.setEnabled('wikidata',true);
    await tick();
    api.selectCountry('FR'); // country changes while style fetch is pending
    pending.splice(0).forEach(resolve=>resolve());
    await loading;
    assert.equal(Object.keys(sources).length,1);
    assert.equal(layers['heritage-wikidata-0'].paint['circle-color'],'#123456');
    assert.equal(layers['heritage-wikidata-0']['source-layer'],'wikidata');
    assert.equal(lastCamera.zoom,5,'256px Leaflet -> 512px MapLibre zoom');
    assert.equal(lastCamera.bearing,-20,'Leaflet clockwise map rotation is inverted for GL camera');
    assert(evaluate(layers['heritage-wikidata-0'].filter,...capitals.FR));
    assert(!evaluate(layers['heritage-wikidata-0'].filter,...capitals.DE));
    assert([...attributions][0].includes('original attribution'));
    api.selectCountry(null);
    assert(!evaluate(layers['heritage-wikidata-0'].filter,...capitals.FR));
    assert.equal(layers['heritage-wikidata-0'].layout.visibility,'none');
    assert.equal(attributions.size,0);
    api.selectCountry('ROU');
    assert.equal(api.entries.inventories.row.hidden,true);
    assert.equal(api.entries.wikidata.enabled,true,'country switch keeps independent toggle state');
    await api.setEnabled('wikidata',false);
    assert.equal(layers['heritage-wikidata-0'].layout.visibility,'none');
    await api.setEnabled('wikidata',true);
    assert.equal(Object.keys(sources).length,1,'reenabling reuses one PMTiles source');
    for (const id of ['inventories','damage','osm']) {
        api.selectCountry('DE');
        const loading = api.setEnabled(id,true); await tick(); pending.splice(0).forEach(resolve=>resolve()); await loading;
    }
    assert.equal(Object.keys(sources).length,4);
    Object.values(sources).forEach(s=>assert(s.url.startsWith('pmtiles://https://dacboefvooxgsngxkavx.supabase.co/storage/v1/object/public/Heritage/')));
    api.selectCountry('RO');
    assert.equal(layers['heritage-inventories-0'].layout.visibility,'none');
    assert(!evaluate(layers['heritage-inventories-0'].filter,...capitals.RO,{country:'ROU'}));
    // Within rejects an enclave/hole and a point in bbox but outside a concave boundary.
    countries.DE = {type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[0,0],[5,0],[5,5],[3,5],[3,3],[0,3],[0,0]],[[1,1],[1,2],[2,2],[2,1],[1,1]]]}};
    api.selectCountry('DE');
    assert(!evaluate(api.countryFilter('osm'),1.5,1.5));
    assert(!evaluate(api.countryFilter('osm'),1,4));
    assert(evaluate(api.countryFilter('osm'),4,4));
    delete countries.DE; api.selectCountry('DE');
    assert(!evaluate(api.countryFilter('osm'),4,4),'missing geometry fails closed');
    api.selectCountry(null);
    Object.values(layers).forEach(l=>assert.equal(l.layout.visibility,'none'));
    const html = fs.readFileSync('index.html','utf8');
    assert(!html.includes('id="ukHeritageRow"'));
    assert(html.includes('id="globalHeritageRow"'));
    const sw = fs.readFileSync('sw.js','utf8');
    for (const asset of ['js/heritage-i18n.js?v=20261213-1','js/heritage-layers.js?v=20261213-2']) {
        assert(html.includes(asset)); assert(sw.includes(asset));
    }
    assert(html.indexOf('js/heritage-i18n.js?') < html.indexOf('js/heritage-layers.js?'));
    assert(!html.includes('src="js/asig-heritage.js'));
    assert(html.includes('togglePatrimoniuLayer'),'Romanian Heritage is preserved');
    console.log('PASS: native/English labels for all 50 countries, invariant OSM, live language updates; 4 sublayers × DE/FR/RO × 4 zooms; live filters, null country, RO exclusion, holes, missing geometry, async race, source reuse, attribution, style preservation. No live tiles used.');
})().catch(error=>{console.error(error);process.exitCode=1;});
