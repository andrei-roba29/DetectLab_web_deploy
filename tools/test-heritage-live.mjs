#!/usr/bin/env node
/* Real rendered-feature audit, no mocked style/tile responses. Requires Chromium and bucket access.
 * npm ci && npx playwright install chromium && npm run test:heritage:live
 * Optional CHROMIUM_EXECUTABLE=/path/to/chromium. Does not start the application/backend or need auth.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
const require = createRequire(import.meta.url);
const topojson = require('../js/topojson-client.min.js');
const root = path.resolve(import.meta.dirname, '..');
const atlas = JSON.parse(await fs.readFile(path.join(root,'data/countries-50m.json'),'utf8'));
const world = topojson.feature(atlas,atlas.objects.countries).features;
const countryNames = {DE:'Germany',FR:'France',RO:'Romania'};
const boundaries = Object.fromEntries(Object.entries(countryNames).map(([iso,name])=>[iso,world.find(f=>f.properties.name===name)]));
const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/leaflet.css"><link rel="stylesheet" href="/css/maplibre-gl.css">
<style>#map{position:absolute;inset:0}#globalHeritageRow{position:relative;z-index:900;background:white;width:350px}[hidden]{display:none!important}</style>
<div id="map"></div><div id="globalHeritageRow" hidden><div id="globalHeritageSubLayers"></div></div>
<script src="/js/leaflet.js"></script><script src="/js/maplibre-gl.js"></script><script src="/js/pmtiles.js"></script>
<script>window._dlMap=L.map('map',{zoomAnimation:false,fadeAnimation:false}).setView([49,14],4);
window.DetectLabGlobeGate={getCountryFeature:iso=>window.boundaries[iso]};</script><script src="/js/heritage-i18n.js"></script><script src="/js/heritage-layers.js"></script>`;
const server = http.createServer(async (req,res)=>{
    if (req.url === '/__heritage-audit') {res.setHeader('Content-Type','text/html');res.end(html);return;}
    const file = path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://audit.invalid').pathname));
    if (!file.startsWith(root+path.sep)) {res.writeHead(403).end();return;}
    try {
        const types={'.js':'application/javascript','.css':'text/css','.json':'application/json'};
        res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
    } catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'0.0.0.0',resolve));
let browser;
function inRing([x,y], ring) {
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
        const [xi,yi]=ring[i], [xj,yj]=ring[j];
        if ((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) inside=!inside;
    }
    return inside;
}
function inside(point, feature) {
    const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
    return polygons.some(p=>inRing(point,p[0])&&!p.slice(1).some(h=>inRing(point,h)));
}
try {
    browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page=await browser.newPage({viewport:{width:1200,height:800}});
    await page.addInitScript(boundaries=>{window.boundaries=boundaries;},boundaries);
    const requests=[], failures=[], rangeStatuses=[];
    page.on('request',r=>{if(r.url().includes('.pmtiles'))requests.push({url:r.url(),range:r.headers().range});});
    page.on('requestfailed',r=>failures.push(r.url()+': '+r.failure()?.errorText));
    page.on('response',r=>{if(r.url().includes('.pmtiles'))rangeStatuses.push(r.status());});
    await page.goto(`http://127.0.0.1:${server.address().port}/__heritage-audit`);
    await page.waitForFunction(()=>window.DetectLabHeritage);
    assert.equal(requests.length,0,'off by default must not load archives');
    const counts={};
    for (const iso of ['DE','FR','RO']) {
        await page.evaluate(iso=>{window._detectlabSelectedCountry=iso;window.DetectLabHeritage.selectCountry(iso);},iso);
        assert.equal(await page.evaluate(()=>Object.values(DetectLabHeritage.entries).filter(e=>!e.row.hidden).length),iso==='RO'?3:4);
        await page.evaluate(async()=>{await Promise.all(Object.keys(DetectLabHeritage.entries).map(id=>DetectLabHeritage.setEnabled(id,true)));});
        const errors=await page.evaluate(()=>Object.values(DetectLabHeritage.entries).filter(e=>e.status.startsWith('error')).map(e=>e.title+': '+e.status));
        assert.deepEqual(errors,[],'style/source loading errors');
        counts[iso]={inventories:0,wikidata:0,damage:0,osm:0};
        // Deliberately pan into other countries with every switch STILL ON.
        for (const view of [[49,14,4],[48.8566,2.3522,7],[52.52,13.405,7],[44.4268,26.1025,7],[49,14,5]]) {
            await page.evaluate(view=>window._dlMap.setView(view.slice(0,2),view[2],{animate:false}),view);
            await page.waitForFunction(()=>{const gl=DetectLabHeritage.getMap();return gl&&gl.loaded()&&gl.areTilesLoaded();},null,{timeout:60000});
            const result=await page.evaluate(()=>{
                const gl=DetectLabHeritage.getMap(), result={};
                for(const [id,e] of Object.entries(DetectLabHeritage.entries)) {
                    const layers=e.layers.map(l=>l.id).filter(id=>gl.getLayer(id));
                    result[id]={rendered:layers.length?gl.queryRenderedFeatures({layers}).map(f=>({geometry:f.geometry,properties:f.properties})):[],sample:gl.getSource('heritage-'+id)?gl.querySourceFeatures('heritage-'+id,{sourceLayer:({inventories:'sources',wikidata:'wikidata',damage:'damage',osm:'osm'})[id]}).slice(0,10).map(f=>f.properties):[]};
                }
                return result;
            });
            for (const [id, data] of Object.entries(result)) {
                if (id==='inventories'&&iso==='RO') assert.equal(data.rendered.length,0);
                for(const feature of data.rendered) {
                    if(id==='inventories') assert.equal(String(feature.properties.country).toUpperCase(),({DE:'DEU',FR:'FRA',RO:'ROU'})[iso]);
                    else assert(inside(feature.geometry.coordinates,boundaries[iso]),`${id}: rendered point outside ${iso}: ${JSON.stringify(feature.geometry)}`);
                }
                for(const properties of data.sample) {
                    if(id==='inventories') assert.equal(typeof properties.country,'string');
                    else assert(!Object.hasOwn(properties,'country'),`${id}: unexpected country property; inspect schema`);
                }
                counts[iso][id]+=data.rendered.length;
            }
        }
        for(const [id,count] of Object.entries(counts[iso])) if(!(iso==='RO'&&id==='inventories')) assert(count>0,`${iso}/${id}: audit saw no real features; expand views before accepting`);
    }
    await page.evaluate(()=>DetectLabHeritage.selectCountry(null));
    await page.waitForFunction(()=>DetectLabHeritage.getMap().loaded());
    assert.equal(await page.evaluate(()=>DetectLabHeritage.getMap().queryRenderedFeatures().length),0,'no selected country must render zero features');
    assert(requests.length>0);
    for(const r of requests) {assert(r.url.startsWith('https://dacboefvooxgsngxkavx.supabase.co/storage/v1/object/public/Heritage/'));assert(r.range?.startsWith('bytes='),'PMTiles must use Range');}
    assert(rangeStatuses.every(s=>s===206),'archive responses must be partial (206)');
    assert.deepEqual(failures,[]);
    console.log(JSON.stringify({status:'PASS',renderedCounts:counts,rangeRequests:requests.length},null,2));
} finally {
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
}
