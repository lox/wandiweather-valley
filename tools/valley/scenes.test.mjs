import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { HABITATS, LANDMARKS, PLACES, sceneMenu, SEASONS, VIEWS } from '../../internal/valley/web/js/places.js';
import { sceneURL } from '../../internal/valley/web/js/saved-place.js';
import { requestedScene, WEATHER_SCENES } from '../../internal/valley/web/js/debug.js';

test('Scenes keeps places on the timeline and previews in separate lists', () => {
  assert.ok(LANDMARKS.some(p => p.name === 'Chinese Swing Bridge'));
  assert.ok(LANDMARKS.some(p => p.name === 'Morses Creek'));
  assert.ok(VIEWS.some(p => p.name === 'Mystic launch'));
  assert.ok(HABITATS.some(p => p.name === 'Kookaburra gum'));
  assert.ok(HABITATS.some(p => p.name === 'Kangaroo paddock'));
  const places = [...LANDMARKS, ...HABITATS, ...VIEWS];
  assert.deepEqual(new Set(places), new Set(PLACES));
  for (const p of places) {
    assert.ok([p.x, p.north, p.height, p.bearing, p.tilt].every(Number.isFinite), p.name);
    assert.ok(!p.time, p.name);
  }
});

test('the public menu leads with the creek and immediate wildlife encounters', () => {
  const menu = sceneMenu(WEATHER_SCENES);
  assert.equal(menu.landmarks[0].id, 'creek');
  assert.ok(menu.landmarks.some(s => s.id === 'bridge'));
  assert.ok(menu.views.some(s => s.id === 'launch'));
  assert.ok(menu.animals.some(s => s.id === 'roos'));
  assert.ok(menu.animals.some(s => s.id === 'birds'));
  assert.ok(menu.weather.some(s => s.id === 'mist'));
  const full = sceneMenu(WEATHER_SCENES, true);
  for (const tab of ['landmarks', 'views', 'animals', 'weather']) {
    const items = menu[tab];
    assert.ok(items.length <= 6, tab);
    assert.equal(new Set(items).size, items.length, tab);
    for (const item of items) assert.ok(full[tab].includes(item), tab);
  }
});

test('every timeline destination is reachable exactly once without debug', () => {
  const menu = sceneMenu(WEATHER_SCENES);
  assert.deepEqual(menu.habitats, HABITATS);
  const visits = [...menu.landmarks, ...menu.moreLandmarks, ...menu.views, ...menu.moreViews, ...menu.habitats];
  assert.equal(visits.length, PLACES.length);
  assert.deepEqual(new Set(visits), new Set(PLACES));
});

test('debug keeps the full catalogue and unlisted previews still open from links', () => {
  const menu = sceneMenu(WEATHER_SCENES, true);
  assert.deepEqual(menu.landmarks, LANDMARKS);
  assert.deepEqual(menu.habitats, HABITATS);
  assert.deepEqual(menu.views, VIEWS);
  assert.deepEqual(menu.moreLandmarks, []);
  assert.deepEqual(menu.moreViews, []);
  assert.deepEqual(menu.animals, WEATHER_SCENES.filter(s => s.animal));
  assert.deepEqual(menu.weather, WEATHER_SCENES.filter(s => !s.animal));
  for (const scene of WEATHER_SCENES) {
    for (const key of ['scene', 'debug']) {
      assert.equal(requestedScene(new URLSearchParams({ [key]: scene.id })), scene);
    }
  }
});

test('the four seasonal views change the date without prescribing a location or time', () => {
  assert.deepEqual(SEASONS.map(s => s.id), ['summer', 'autumn', 'winter', 'spring']);
  for (const season of SEASONS) {
    assert.ok(season.day.length === 2 && season.day.every(Number.isInteger));
    assert.ok(!season.time && !season.view, season.name);
  }
});

test('every destination, season and preview has a distinct id and a local thumbnail', () => {
  const scenes = [...PLACES, ...WEATHER_SCENES, ...SEASONS];
  assert.equal(new Set(scenes.map(s => s.id)).size, scenes.length);
  for (const { id } of scenes) {
    const file = new URL(`../../internal/valley/web/scenes/${id}.webp`, import.meta.url);
    assert.ok(existsSync(file), id);
  }
});

test('a recognised scene takes priority, otherwise legacy debug links still work', () => {
  const preview = query => requestedScene(new URLSearchParams(query))?.id;
  assert.equal(preview('scene=unknown&debug=mist'), 'mist');
  assert.equal(preview('debug=mist&scene=birds'), 'birds');
  assert.equal(preview('debug=mist'), 'mist');
  assert.equal(preview('scene=birds'), 'birds');
  assert.equal(preview('scene=unknown&debug=unknown'), undefined);
  assert.equal(preview('debug'), undefined);
});

test('a scene link shares the preview without sharing the previous camera or enabling stats', () => {
  const hash = '#13,830,3.8,270,-45,fly';
  const start = 'https://example.test/valley?detail=3' + hash;
  const animals = sceneURL(start, 'birds', hash);
  assert.equal(animals.href, 'https://example.test/valley?detail=3&scene=birds');
  const weather = sceneURL(animals, 'storm', hash);
  assert.equal(weather.hash, '');
  assert.equal(weather.searchParams.get('scene'), 'storm');
  assert.equal(sceneURL(weather, null, hash).href, start);
});

test('a preview consumes a one-shot flight so reloading after Exit restores the camera', () => {
  const hash = '#13,830,3.8,270,-45,fly';
  for (const key of ['scene', 'debug']) {
    const start = 'https://example.test/valley?detail=3&' + key + '=mist&paraglide=landing' + hash;
    const preview = sceneURL(start, 'mist', hash);
    assert.equal(preview.search, '?detail=3&' + key + '=mist');
    const exit = sceneURL(preview, null, hash);
    assert.equal(exit.href, 'https://example.test/valley?detail=3' + (key === 'debug' ? '&debug=' : '') + hash);
  }
});

test('switching scenes in debug mode retains stats and leaves one unambiguous preview', () => {
  for (const query of ['?debug=mist', '?debug=&scene=birds']) {
    const next = sceneURL('https://example.test/valley' + query + '#1,2,3,4,5', 'fog', '');
    assert.equal(next.search, '?debug=fog');
    assert.equal(next.hash, '');
    assert.equal(sceneURL(next, null, '').search, '?debug=');
  }
});
