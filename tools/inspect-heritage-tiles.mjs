#!/usr/bin/env node
// Run with unrestricted HTTPS access to the public bucket. Reads ranges, never an entire archive.
import assert from 'node:assert/strict';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
const base = 'https://dacboefvooxgsngxkavx.supabase.co/storage/v1/object/public/Heritage/';
const files = [
    ['sources-all.pmtiles', 'inventory-snapshots.style.json', true],
    ['wikidata-heritage.pmtiles', 'wikidata-heritage.style.json', false],
    ['osm-damage-planet.pmtiles', 'osm-damage-planet.style.json', false],
    ['osm-heritage-planet.pmtiles', 'osm-heritage-planet.style.json', false]
];
function tileAt(lng, lat, z) {
    return [z, Math.floor((lng+180)/360*2**z), Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z)];
}
for (const [file, styleFile, inventory] of files) {
    const response = await fetch(base + styleFile, {signal:AbortSignal.timeout(20000)});
    assert(response.ok, `${styleFile}: HTTP ${response.status}`);
    const style = await response.json(), archive = new PMTiles(base + file);
    const header = await archive.getHeader();
    const metadata = await archive.getMetadata();
    console.log(file, {minZoom:header.minZoom,maxZoom:header.maxZoom,vector_layers:metadata.vector_layers});
    for (const layer of style.layers.filter(l=>l['source-layer'])) {
        let inspected = false;
        for (const [lng,lat] of [[13.405,52.52],[2.3522,48.8566],[26.1025,44.4268]]) {
            const [z,x,y] = tileAt(lng,lat,Math.max(header.minZoom,Math.min(6,header.maxZoom)));
            const tile = await archive.getZxy(z,x,y);
            if (!tile) continue;
            const vector = new VectorTile(new PbfReader(new Uint8Array(tile.data)));
            const source = vector.layers[layer['source-layer']];
            assert(source, `Style source-layer ${layer['source-layer']} absent from ${file}`);
            if (!source.length) continue;
            const properties = source.feature(0).properties;
            console.log(JSON.stringify({file,tile:[z,x,y],sourceLayer:layer['source-layer'],count:source.length,properties},null,2));
            if (inventory) assert.equal(typeof properties.country,'string','Inventories must expose country');
            else assert(!Object.hasOwn(properties,'country'),'Country column unexpectedly exists; re-evaluate spatial-only strategy');
            inspected = true;
        }
        assert(inspected, `No non-empty tile found for ${file}; expand the sampling locations before accepting`);
    }
}
