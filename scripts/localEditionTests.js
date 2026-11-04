const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { parse } = require('@babel/parser');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

function handlerFrom(file, name, bindings) {
  const source = read(file);
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  let handler;
  visit(ast, node => {
    if (node.type === 'VariableDeclarator' && node.id.name === name) handler = node.init;
  });
  assert.ok(handler, `${file}: ${name}`);
  return vm.runInNewContext(`(${source.slice(handler.start, handler.end)})`, bindings);
}

async function loadModule(file, mocks = {}) {
  const context = vm.createContext({ setTimeout, clearTimeout });
  const modules = new Map();
  async function getModule(name) {
    if (modules.has(name)) return modules.get(name);
    let module;
    if (Object.hasOwn(mocks, name)) {
      const exports = mocks[name];
      module = new vm.SyntheticModule(Object.keys(exports), function () {
        for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
      }, { context });
    } else {
      module = new vm.SourceTextModule(read(name), { context });
    }
    modules.set(name, module);
    await module.link(specifier => getModule(specifier.startsWith('.')
      ? `${path.posix.join(path.posix.dirname(name), specifier)}.js`
      : specifier));
    return module;
  }
  const module = await getModule(file);
  await module.evaluate();
  return module.namespace;
}

async function localStore(initial = {}, options = {}) {
  const disk = new Map(Object.entries(initial));
  const writes = [];
  const storage = {
    async getItem(key) { return disk.get(key) ?? null; },
    async multiGet(keys) { return keys.map(key => [key, disk.get(key) ?? null]); },
    async multiSet(entries) {
      if (options.beforeMultiSet) await options.beforeMultiSet(entries);
      for (const [key, value] of entries) disk.set(key, value);
    },
    async setItem(key, value) {
      if (options.beforeWrite) await options.beforeWrite(key, value);
      writes.push([key, value]);
      disk.set(key, value);
    },
    async multiRemove(keys) {
      if (options.beforeRemove) await options.beforeRemove(keys);
      for (const key of keys) disk.delete(key);
    },
  };
  const data = await loadModule('lib/localData.js', {
    '@react-native-async-storage/async-storage': { default: storage },
  });
  return { data, disk, writes };
}

test('existing local trips and memos keep their original storage keys and data', async () => {
  const trips = [{ id: 7, city: 'Kyoto', days: [], customLegacyField: 'keep' }];
  const memos = [{ id: 3, tripId: 7, category: 'packing', items: [] }];
  const store = await localStore({
    '@wandernote_trips': JSON.stringify(trips), '@wandernote_memos': JSON.stringify(memos),
  });
  assert.deepEqual(plain(await store.data.loadLocalTrips()), trips);
  assert.deepEqual(plain(await store.data.loadLocalMemos()), memos);
  assert.equal(store.writes.length, 0);
});

test('empty install works offline without account or session', async () => {
  const { data } = await localStore();
  assert.deepEqual(plain(await data.loadLocalTrips()), []);
  assert.deepEqual(plain(await data.loadLocalMemos()), []);
});

test('100 trips and packing lists save and reload without a plan-based limit', async () => {
  const { data, disk } = await localStore();
  const records = Array.from({ length: 100 }, (_, id) => ({ id, days: [], category: 'packing' }));
  await data.saveLocalTrips(records);
  await data.saveLocalMemos(records);
  const restarted = await localStore(Object.fromEntries(disk));
  assert.equal((await restarted.data.loadLocalTrips()).length, 100);
  assert.equal((await restarted.data.loadLocalMemos()).length, 100);
});

test('writes are serialized and loads wait for the newest completed write', async () => {
  let finish;
  const gate = new Promise(resolve => { finish = resolve; });
  let calls = 0;
  const { data } = await localStore({}, { beforeWrite: async () => { if (++calls === 1) await gate; } });
  const first = data.saveLocalTrips([{ id: 1 }]);
  const second = data.saveLocalTrips([{ id: 2 }]);
  const loaded = data.loadLocalTrips();
  await Promise.resolve();
  assert.equal(calls, 1);
  finish();
  await Promise.all([first, second]);
  assert.deepEqual(plain(await loaded), [{ id: 2 }]);
});

test('failed saves reject, preserve disk contents and allow retry', async () => {
  let fail = true;
  const { data, disk } = await localStore({ '@wandernote_trips': '[{"id":1}]' }, {
    beforeWrite: () => { if (fail) throw new Error('Disk full'); },
  });
  await assert.rejects(data.saveLocalTrips([{ id: 2 }]), /Disk full/);
  assert.equal(disk.get('@wandernote_trips'), '[{"id":1}]');
  fail = false;
  await data.saveLocalTrips([{ id: 2 }]);
  assert.deepEqual(plain(await data.loadLocalTrips()), [{ id: 2 }]);
});

test('local archive replacement saves trips, lists, and profile together and rolls back on failure', async () => {
  let fail = true;
  const initial = {
    '@wandernote_trips': '[{"id":1}]',
    '@wandernote_memos': '[{"id":2}]',
    '@wn_nickname': 'Old name',
    '@wn_avatar': 'file:///old-avatar.jpg',
  };
  const { data, disk } = await localStore(initial, {
    beforeMultiSet: () => { if (fail) { fail = false; throw new Error('Storage unavailable'); } },
  });
  await assert.rejects(data.replaceLocalRecords({ trips: [{ id: 3 }], memos: [], nickname: 'New name', avatarUri: null }), /Storage unavailable/);
  assert.deepEqual(Object.fromEntries(disk), initial);
  await data.replaceLocalRecords({ trips: [{ id: 3 }], memos: [], nickname: 'New name', avatarUri: null });
  assert.equal(disk.get('@wandernote_trips'), '[{"id":3}]');
  assert.equal(disk.get('@wandernote_memos'), '[]');
  assert.equal(disk.get('@wn_nickname'), 'New name');
  assert.equal(disk.get('@wn_avatar'), '');
});

test('malformed saved data is not silently reset or overwritten', async () => {
  for (const raw of ['{broken', '{}', 'null']) {
    const { data, disk, writes } = await localStore({ '@wandernote_trips': raw, '@wandernote_memos': raw });
    await assert.rejects(data.loadLocalTrips());
    await assert.rejects(data.loadLocalMemos());
    await assert.rejects(data.removeLocalPackingListsForTrip(1));
    assert.equal(disk.get('@wandernote_trips'), raw);
    assert.equal(disk.get('@wandernote_memos'), raw);
    assert.equal(writes.length, 0);
  }
});

test('trip deletion removes only its linked packing lists, not other notes', async () => {
  const memos = [
    { id: 1, category: 'packing', tripId: 7 }, { id: 2, category: 'packing', tripId: '7' },
    { id: 3, category: 'note', tripId: 7 }, { id: 4, category: 'packing', tripId: 8 },
    { id: 5, category: 'packing', tripId: null },
  ];
  const { data } = await localStore({ '@wandernote_memos': JSON.stringify(memos) });
  await data.removeLocalPackingListsForTrip(7);
  assert.deepEqual(plain(await data.loadLocalMemos()).map(m => m.id), [3, 4, 5]);
  await assert.rejects(data.removeLocalPackingListsForTrip(null), /Missing trip/);
});

async function mediaStore(files = [], failCopy = false, options = {}) {
  const existing = new Set(files);
  const copies = [];
  const deletions = [];
  const api = {
    documentDirectory: 'file:///new/Documents/', cacheDirectory: 'file:///new/Library/Caches/',
    async makeDirectoryAsync(uri) { existing.add(uri); },
    async getInfoAsync(uri) { return { exists: existing.has(uri) }; },
    async copyAsync(copy) {
      if (failCopy) throw new Error('Disk full');
      assert.ok(existing.has(copy.from), 'copy source exists');
      copies.push(copy);
      existing.add(copy.to);
    },
    async readDirectoryAsync(uri) {
      return [...existing].filter(file => file.startsWith(uri) && file !== uri).map(file => file.slice(uri.length));
    },
    async deleteAsync(uri) {
      if (options.beforeDelete) await options.beforeDelete(uri);
      deletions.push(uri);
      existing.delete(uri);
    },
  };
  const data = await loadModule('lib/localMedia.js', { 'expo-file-system/legacy': api });
  return { data, existing, copies, deletions };
}

test('new media is copied out of cache into documents with unique filenames', async () => {
  const source = 'file:///new/Library/Caches/photo.jpg';
  const { data, copies } = await mediaStore([source]);
  const first = await data.storeLocalMedia(source);
  const second = await data.storeLocalMedia(source);
  assert.match(first, /^file:\/\/\/new\/Documents\/wandernote-media\/.+\.jpg$/);
  assert.notEqual(first, second);
  assert.equal(await data.storeLocalMedia(first), first);
  assert.equal(copies.length, 2);
  await assert.rejects(data.storeLocalMedia('https://example.com/photo.jpg'), /local media/);
});

test('media errors do not create a saved record pointing to a failed copy', async () => {
  const source = 'file:///new/Library/Caches/photo.jpg';
  const { data } = await mediaStore([source], true);
  await assert.rejects(data.storeLocalMedia(source), /Disk full/);
  assert.equal(await data.preserveExistingMedia(source), source);
});

test('old cache photos are preserved; missing and remote media references are retained', async () => {
  const source = 'file:///new/Library/Caches/photo.jpg';
  const { data } = await mediaStore([source, 'file:///new/Documents/wandernote-media/avatar.jpg']);
  assert.equal(await data.preserveExistingMedia('file:///old/Documents/wandernote-media/avatar.jpg'),
    'file:///new/Documents/wandernote-media/avatar.jpg');
  const trips = [{ id: 1, days: [{ photos: [
    { id: 1, uri: 'file:///old/Library/Caches/photo.jpg' },
    { id: 2, uri: 'file:///missing.jpg' }, { id: 3, uri: 'https://example.com/old.jpg' },
  ] }] }];
  const saved = await data.preserveTripMedia(trips);
  assert.match(saved[0].days[0].photos[0].uri, /Documents\/wandernote-media\//);
  assert.equal(saved[0].days[0].photos[1].uri, 'file:///missing.jpg');
  assert.equal(saved[0].days[0].photos[2].uri, 'https://example.com/old.jpg');
  assert.equal(trips[0].days[0].photos[0].uri, 'file:///old/Library/Caches/photo.jpg');
  assert.equal(await data.preserveTripMedia(saved), saved);
});

test('all local draft modes, including empty trips, produce usable offline text', async () => {
  const drafts = await loadModule('lib/travelStoryFallback.js');
  const trip = { city: 'Kyoto', days: [{ date: '2026-10-14', memos: [{ text: 'A quiet garden' }], photos: [{}] }] };
  for (const mode of ['diary', 'social', 'summary']) {
    assert.ok(drafts.buildLocalTravelStory({ mode }).length > 50);
    const text = drafts.buildLocalTravelStory({ mode, trip });
    assert.match(text, /Kyoto/);
    assert.match(text, /A quiet garden/);
  }
  assert.match(drafts.buildLocalItinerary({ destination: 'Kyoto', days: '3' }), /Day 3/);
  assert.ok(drafts.buildLocalItinerary().length > 50);
  assert.equal(Object.keys(drafts.buildLocalPackingGroups('Kyoto', '3').groups).length, 6);
  assert.match(drafts.buildLocalTravelStory({ trip: { city: 'Kyoto', days: [{ memos: [{ text: 'Legacy note', tag: 'custom-tag' }] }] } }), /custom-tag: Legacy note/);
});

test('packing list share text preserves groups, checked state, reminders, and omits headers', async () => {
  const { buildPackingListShareText } = await loadModule('lib/packingListShare.js');
  const message = buildPackingListShareText({
    memo: {
      title: 'Kyoto essentials',
      items: [
        { text: 'Passport', groupKey: 'Documents', checked: true },
        { text: 'Adapter', groupKey: 'Electronics', remind: true },
        { text: 'Snacks', checked: false },
        { text: 'Documents', groupKey: 'Documents', isHeader: true },
        { text: '  ', groupKey: 'Documents' },
      ],
    },
    tripName: 'Kyoto',
    labels: {
      progress: (done, total) => `${done}/${total} packed`,
      later: 'Later', source: 'WanderNote', untitled: 'Packing list',
    },
  });
  assert.equal(message, [
    'Kyoto essentials', '1/3 packed', 'Kyoto', '', 'Documents', '☑ Passport',
    '', 'Electronics', '☐ Adapter (Later)', '', '☐ Snacks', '', '— WanderNote',
  ].join('\n'));
  assert.doesNotMatch(message, /file:|https?:/);
});

test('local drafts and generated packing lists use every selected UI language', async () => {
  const i18next = require('i18next');
  const drafts = await loadModule('lib/travelStoryFallback.js');
  const english = (await loadModule('i18n/en.js')).default;
  const required = Object.keys(english).filter(key => /^(draft_|destination_search|local_media_cleanup_failed)/.test(key));
  for (const locale of ['en', 'zh', 'es', 'fr', 'ja', 'ko', 'th']) {
    const dictionary = (await loadModule(`i18n/${locale}.js`)).default;
    for (const key of required) assert.ok(dictionary[key], `${locale}: ${key}`);
    const instance = i18next.createInstance();
    await instance.init({ lng: locale, resources: { [locale]: { translation: dictionary } }, interpolation: { escapeValue: false } });
    const translate = instance.t.bind(instance);
    for (const mode of ['diary', 'summary', 'social']) {
      const result = drafts.buildLocalTravelStory({ mode, translate, trip: { city: 'Kyoto', days: [{ memos: [{ text: 'My real note', tag: 'food' }], photos: [] }] } });
      assert.match(result, /Kyoto/);
      assert.match(result, /My real note/);
      assert.doesNotMatch(result, /{{|draft_|undefined/);
      if (locale !== 'en') assert.doesNotMatch(result, /A Travel Story|Trip Summary|Saved photos/);
    }
    const plan = drafts.buildLocalItinerary({ destination: 'Kyoto', days: 3, translate });
    assert.match(plan, /Kyoto/);
    assert.doesNotMatch(plan, /{{|undefined/);
    if (locale !== 'en') assert.doesNotMatch(plan, /Morning:|Afternoon:|Evening:/);
    const packing = drafts.buildLocalPackingGroups('Kyoto', 3, translate);
    assert.equal(Object.keys(packing.groups).length, 6);
    assert.ok(Object.values(packing.groups).every(items => items.length === 5));
    assert.doesNotMatch(JSON.stringify(packing), /{{|undefined/);
  }
});

test('only unreferenced, app-owned media is removed after records have been saved', async () => {
  const directory = 'file:///new/Documents/wandernote-media/';
  const removed = `${directory}removed.jpg`;
  const retained = `${directory}shared.jpg`;
  const avatar = `${directory}avatar.jpg`;
  const external = 'file:///other/photo.jpg';
  const { data, existing, deletions } = await mediaStore([removed, retained, avatar, external]);
  const previous = [{ days: [{ photos: [removed, retained, avatar, external, `${directory}../outside.jpg`].map(uri => ({ uri })) }] }];
  await data.removeUnusedTripMedia(previous, [{ days: [{ photos: [{ uri: retained }] }] }], avatar);
  assert.deepEqual(deletions, [removed]);
  assert.ok(existing.has(retained));
  assert.ok(existing.has(avatar));
  assert.ok(existing.has(external));
});

test('reset cleanup retries its original file list without deleting new media', async () => {
  const directory = 'file:///new/Documents/wandernote-media/';
  const oldPhoto = `${directory}old.jpg`;
  const source = 'file:///new/Library/Caches/new.jpg';
  let blocked = true;
  const { data, existing } = await mediaStore([directory, oldPhoto, source], false, {
    beforeDelete: () => { if (blocked) throw new Error('File locked'); },
  });
  const snapshot = await data.listLocalMedia();
  assert.deepEqual(plain(snapshot), [oldPhoto]);
  await assert.rejects(data.deleteLocalMedia(snapshot), /File locked/);
  const newPhoto = await data.storeLocalMedia(source);
  blocked = false;
  await data.deleteLocalMedia(snapshot);
  assert.ok(!existing.has(oldPhoto));
  assert.ok(existing.has(newPhoto));
});

test('local reset drains pending writes and does not resurrect records if media cleanup fails', async () => {
  const { data, disk } = await localStore({ '@wn_nickname': 'Name', '@wn_avatar': 'file:///avatar.jpg', '@wandernote_language': 'zh' });
  const write = data.saveLocalTrips([{ id: 1, days: [] }]);
  const clear = data.clearLocalData();
  await Promise.all([write, clear]);
  const media = await mediaStore(['file:///new/Documents/wandernote-media/old.jpg'], false, { beforeDelete: () => { throw new Error('File locked'); } });
  await assert.rejects(media.data.deleteLocalMedia(['file:///new/Documents/wandernote-media/old.jpg']), /File locked/);
  assert.deepEqual(plain(await data.loadLocalTrips()), []);
  assert.deepEqual(plain(await data.loadLocalMemos()), []);
  assert.equal(disk.has('@wn_nickname'), false);
  assert.equal(disk.has('@wn_avatar'), false);
  assert.equal(disk.get('@wandernote_language'), 'zh');
  const profile = read('screens/ProfileScreen.js');
  assert.ok(profile.indexOf('await clearLocalRecords();') < profile.indexOf('await deleteLocalMedia(mediaToDelete)'), 'clear visible state before media cleanup');
  assert.doesNotMatch(profile, /setTrips\(\[\]\)/, 'reset must not resave stale state');
});

test('native place lookups are serialized, cached, bounded, and optional offline', async () => {
  const calls = [];
  let resolveFirst;
  const first = new Promise(resolve => { resolveFirst = resolve; });
  const geo = await loadModule('lib/geocoding.js', {
    'expo-location': { geocodeAsync: async query => { calls.push(query); return query === 'First Place' ? first : [{ latitude: 10, longitude: 20 }]; } },
  });
  const pending = geo.lookupPlaceCoordinates('First Place', 15);
  const duplicate = geo.lookupPlaceCoordinates('first place', 15);
  const queued = geo.lookupPlaceCoordinates('Second Place', 15);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(calls, ['First Place']);
  assert.equal(await pending, null);
  assert.equal(await duplicate, null);
  assert.equal(await queued, null);
  resolveFirst([{ latitude: 1, longitude: 2 }]);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(plain(await geo.lookupPlaceCoordinates('first place')), { lat: 1, lng: 2 });
  assert.deepEqual(plain(await geo.lookupPlaceCoordinates('second place')), { lat: 10, lng: 20 });
  assert.deepEqual(calls, ['First Place', 'Second Place']);
  const offline = await loadModule('lib/placeSearch.js', {
    'expo-location': { geocodeAsync: async () => { throw new Error('Offline'); } },
  });
  assert.deepEqual(plain(await offline.searchPlaces('Unknown place XYZ')), []);
  assert.deepEqual(plain(await offline.searchPlaces('')), []);
  const home = read('screens/HomeScreen.js');
  assert.match(home, /onSubmitEditing=\{findDestination\}/);
  assert.doesNotMatch(home, /setTimeout\(/, 'typing must not trigger network autocomplete');
  assert.doesNotMatch(read('lib/geocoding.js') + read('lib/placeSearch.js'), /nominatim\.openstreetmap|fetch\(/i);
});

test('all tabs share trip detail routes and photo filters have no remaining entry', () => {
  const ast = parse(read('App.js'), { sourceType: 'module', plugins: ['jsx'] });
  let navigator;
  visit(ast, node => {
    if (node.type === 'JSXElement' && node.openingElement.name.type === 'JSXMemberExpression'
      && node.openingElement.name.object.name === 'Stack' && node.openingElement.name.property.name === 'Navigator') navigator = node;
  });
  assert.ok(navigator);
  const shared = navigator.children.filter(child => child.type === 'JSXElement')
    .map(child => child.openingElement.attributes.find(attribute => attribute.name?.name === 'name')?.value?.value);
  for (const route of ['TripDetail', 'DayDetail', 'TripMemo', 'TripBudget']) assert.ok(shared.includes(route), route);
  assert.ok(navigator.openingElement.attributes.some(attribute => attribute.name?.name === 'key' && attribute.value.expression.name === 'activeTab'), 'switching tabs must reset the detail stack');
  assert.equal(fs.existsSync(path.join(root, 'screens/PhotoFilterScreen.js')), false);
  assert.doesNotMatch(read('App.js') + read('screens/ProfileScreen.js'), /PhotoFilter|profile_photo_filter/);
});

test('trip persistence does not delete media on a failed save and preserves newer queued edits', async () => {
  const old = [{ id: 1, days: [{ photos: [{ uri: 'file:///old.jpg' }] }] }];
  const latest = [{ id: 2, days: [] }];
  const cleanup = [];
  const alerts = [];
  let fail = true;
  const bindings = {
    saveLocalTrips: async () => { if (fail) throw new Error('Disk full'); },
    savedTripsRef: { current: old }, tripsRef: { current: latest },
    AsyncStorage: { getItem: async () => 'file:///avatar.jpg' },
    removeUnusedTripMedia: async (...args) => { cleanup.push(plain(args)); },
    Alert: { alert: (...args) => alerts.push(args) }, t: key => key,
  };
  const persist = handlerFrom('App.js', 'persistTrips', bindings);
  assert.equal(await persist([]), false);
  assert.equal(cleanup.length, 0);
  assert.equal(bindings.savedTripsRef.current, old);
  assert.equal(alerts.length, 1);
  fail = false;
  assert.equal(await persist([]), true);
  assert.deepEqual(cleanup[0], [old, latest, 'file:///avatar.jpg']);
  assert.deepEqual(plain(bindings.savedTripsRef.current), []);
});

test('expense save handler retains the editor on failure and retries the same record identity', async () => {
  const { createTripExpense } = await loadModule('lib/tripExpenses.js');
  let expenses = [];
  let succeed = false;
  const savedIds = [];
  const closes = [];
  const bindings = {
    saving: false, amount: '12.50', currency: 'USD', category: 'food', date: new Date(2026, 9, 28), note: 'Lunch', editingExpense: null,
    createTripExpense, formatDate: () => '2026.10.28',
    t: key => key, Alert: { alert: () => assert.fail('valid amount must not alert') }, Keyboard: { dismiss() {} },
    setSaving: value => { bindings.saving = value; },
    setEditingExpense: value => { bindings.editingExpense = value; savedIds.push(value.id); },
    setShowEditor: value => closes.push(value),
    updateExpenses: async updater => { expenses = updater(expenses); return succeed; },
  };
  // The same context is reused so React's state updates are reflected on retry.
  const context = vm.createContext(bindings);
  const source = read('screens/TripBudgetScreen.js');
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  let node;
  visit(ast, value => { if (value.type === 'VariableDeclarator' && value.id.name === 'saveExpense') node = value.init; });
  const save = vm.runInContext(`(${source.slice(node.start, node.end)})`, context);
  await save();
  assert.deepEqual(closes, []);
  assert.equal(expenses.length, 1);
  assert.equal(bindings.saving, false);
  succeed = true;
  await save();
  assert.deepEqual(closes, [false]);
  assert.equal(expenses.length, 1);
  assert.equal(savedIds[0], savedIds[1]);
});

test('clear-data handler clears visible records before retryable media cleanup', async () => {
  const events = [];
  const alerts = [];
  const bindings = {
    isClearing: false, setIsClearing: value => events.push(`clearing:${value}`),
    listLocalMedia: async () => ['file:///old.jpg'],
    clearLocalRecords: async () => { events.push('disk cleared'); events.push('state cleared'); },
    setNickname: () => {}, setAvatarUri: () => {},
    deleteLocalMedia: async () => { events.push('cleanup'); throw new Error('Locked'); },
    Alert: { alert: (...args) => alerts.push(args) }, t: key => key,
  };
  const clear = handlerFrom('screens/ProfileScreen.js', 'handleClearLocalData', bindings);
  clear();
  await alerts[0][2][1].onPress();
  assert.deepEqual(events, ['clearing:true', 'disk cleared', 'state cleared', 'cleanup', 'clearing:false']);
  assert.equal(alerts[1][1], 'local_media_cleanup_failed');
  await alerts[1][2][0].onPress();
  assert.equal(events.filter(item => item === 'disk cleared').length, 1, 'media retry must not clear new records');
});

test('reset blocks late background trip writes until durable data and visible state are both cleared', async () => {
  let finishClear;
  const pendingClear = new Promise(resolve => { finishClear = resolve; });
  const writes = [];
  const state = [];
  const bindings = {
    resettingRef: { current: false }, tripsRef: { current: [{ id: 1 }] }, savedTripsRef: { current: [{ id: 1 }] },
    setResetting() {}, setTripsState: value => state.push(plain(value)),
    clearLocalData: () => pendingClear,
    persistTrips: async value => { writes.push(plain(value)); return true; },
  };
  const reset = handlerFrom('App.js', 'clearLocalRecords', bindings);
  const update = handlerFrom('App.js', 'setTrips', bindings);
  const clearing = reset();
  assert.equal(await update(current => current.map(trip => ({ ...trip, coords: { lat: 1, lng: 2 } }))), false);
  assert.equal(writes.length, 0);
  finishClear();
  await clearing;
  assert.deepEqual(plain(bindings.tripsRef.current), []);
  assert.deepEqual(plain(bindings.savedTripsRef.current), []);
  assert.equal(await update(current => current.map(trip => ({ ...trip, city: 'Late update' }))), true);
  assert.deepEqual(writes, [[]]);
  assert.deepEqual(state, [[], []]);
});

test('AI trip picker keeps the translation function unshadowed in trip rows', () => {
  const ast = parse(read('screens/AIScreen.js'), { sourceType: 'module', plugins: ['jsx'] });
  let tripPicker;
  visit(ast, node => {
    if (node.type === 'CallExpression'
      && node.callee.type === 'MemberExpression'
      && node.callee.object.name === 'trips'
      && node.callee.property.name === 'map') {
      tripPicker = node;
    }
  });
  assert.ok(tripPicker, 'trips.map should render the available trip rows');
  assert.notEqual(tripPicker.arguments[0].params[0].name, 't', 'trip row must not shadow useTranslation().t');
  assert.match(read('screens/AIScreen.js'), /trip\.days\.length\}\s*\{t\('unit_days'/);
});

test('local search finds trips and dated journal notes without a backend', async () => {
  const { searchLocalTravelData } = await loadModule('lib/localSearch.js');
  const trips = [
    { id: 1, city: 'Kyoto', country: 'Japan', date: '2026.04', plannedEndDate: '2026.04.15', days: [
      { date: '2026.04.10', memos: [{ id: 2, text: 'Quiet walk through the bamboo grove', tag: '景色' }] },
    ] },
    { id: 3, city: 'Taipei', country: 'Taiwan', days: [] },
  ];
  const noteResults = searchLocalTravelData(trips, 'BAMBOO');
  assert.deepEqual(plain(noteResults.trips.map(trip => trip.id)), [1]);
  assert.equal(noteResults.notes[0].day.date, '2026.04.10');
  assert.equal(noteResults.notes[0].memo.id, 2);
  assert.deepEqual(plain(searchLocalTravelData(trips, 'japan').trips.map(trip => trip.id)), [1]);
  assert.deepEqual(plain(searchLocalTravelData(trips, '2026.04.10').trips.map(trip => trip.id)), [1]);
  assert.deepEqual(plain(searchLocalTravelData(trips, '2026.04.15').trips.map(trip => trip.id)), [1]);
  assert.deepEqual(plain(searchLocalTravelData(trips, '').trips.map(trip => trip.id)), [1, 3]);
});

test('trip date ranges validate real calendar dates and count inclusive days', async () => {
  const { formatTripDate, parseTripDate, isTripDateRangeValid, getTripDurationDays, getTripDayNumber } = await loadModule('lib/tripDates.js');
  assert.equal(formatTripDate(new Date(2028, 1, 29)), '2028.02.29');
  assert.equal(parseTripDate('2028.02.29').getDate(), 29);
  assert.equal(parseTripDate('2027.02.29'), null);
  assert.equal(isTripDateRangeValid(null, null), true);
  assert.equal(isTripDateRangeValid('2027.02.29', null), false);
  assert.equal(isTripDateRangeValid('2026.12.31', '2027.01.02'), true);
  assert.equal(isTripDateRangeValid('2026.12.31', '2026.12.30'), false);
  assert.equal(getTripDurationDays('2026.12.31', '2027.01.02'), 3);
  assert.equal(getTripDurationDays('2026.12.31', null), null);
  assert.equal(getTripDayNumber('2026.04.10', '2026.04.15', '2026.04.13'), 4);
  assert.equal(getTripDayNumber('2026.04.10', '2026.04.15', '2026.04.09'), null);
  assert.equal(getTripDayNumber('2026.04.10', '2026.04.15', '2026.04.16'), null);
  assert.equal(getTripDayNumber('2026.04.10', null, '2026.04.11'), 2);
  const { createTrip } = await loadModule('lib/models.js');
  assert.equal(createTrip({ city: 'Kyoto' }).plannedEndDate, null);
});

test('day memo filters include all tags and normalize legacy Chinese tags', async () => {
  const { filterDayMemos, sortDayMemos } = await loadModule('lib/dayMemoFilters.js');
  const memos = [
    { id: 1, text: 'noodles', tag: 'food' },
    { id: 2, text: 'old record', tag: '美食' },
    { id: 3, text: 'mountain', tag: 'scenery' },
    { id: 4, text: 'untagged legacy' },
  ];
  assert.deepEqual(plain(filterDayMemos(memos, 'food').map(memo => memo.id)), [1, 2]);
  assert.deepEqual(plain(filterDayMemos(memos, 'feeling').map(memo => memo.id)), [4]);
  assert.deepEqual(plain(filterDayMemos(memos, 'all').map(memo => memo.id)), [1, 2, 3, 4]);
  const favorites = [{ id: 5, isFavorite: true }, { id: 6, isFavorite: false }];
  assert.deepEqual(plain(filterDayMemos(favorites, 'favorites').map(memo => memo.id)), [5]);
  assert.deepEqual(plain(sortDayMemos([{ id: 1, time: '08:15' }, { id: 2, time: '19:40' }]).map(memo => memo.id)), [2, 1]);
  assert.deepEqual(plain(sortDayMemos([{ id: 1, time: '08:15' }, { id: 2, time: '19:40' }], 'oldest').map(memo => memo.id)), [1, 2]);
});

test('trip journal search and content filters combine and keep requested date order', async () => {
  const { filterTripDays } = await loadModule('lib/tripTimeline.js');
  const days = [
    { date: '2026.05.03', memos: [{ text: 'Museum visit', tag: 'sightseeing', isFavorite: true }], photos: [], videos: [{ uri: 'local-video' }] },
    { date: '2026.05.01', memos: [], photos: [{ uri: 'local' }] },
    { date: '2026.05.02', memos: [{ text: 'Museum cafe', tag: 'food' }], photos: [{ uri: 'local' }] },
  ];
  assert.deepEqual(plain(filterTripDays(days, { query: 'MUSEUM', content: 'notes', order: 'oldest' }).map(day => day.date)), ['2026.05.02', '2026.05.03']);
  assert.deepEqual(plain(filterTripDays(days, { content: 'photos', order: 'newest' }).map(day => day.date)), ['2026.05.02', '2026.05.01']);
  assert.deepEqual(plain(filterTripDays(days, { content: 'videos' }).map(day => day.date)), ['2026.05.03']);
  assert.deepEqual(plain(filterTripDays(days, { content: 'favorites' }).map(day => day.date)), ['2026.05.03']);
  assert.deepEqual(plain(filterTripDays(days, { query: 'FOOD' }).map(day => day.date)), ['2026.05.02']);
  assert.deepEqual(plain(filterTripDays(days, { query: 'sightseeing', content: 'favorites' }).map(day => day.date)), ['2026.05.03']);
  assert.deepEqual(days.map(day => day.date), ['2026.05.03', '2026.05.01', '2026.05.02']);
});

test('responsive layout adapts phone, Duo inner display, and wider windows without runaway widths', async () => {
  const { getResponsiveLayout, getContentWidth } = await loadModule('lib/responsiveLayout.js');
  for (const width of [320, 375, 390, 402, 430]) {
    const layout = getResponsiveLayout(width);
    assert.equal(layout.isExpanded, false, `compact iPhone width ${width}`);
    assert.equal(layout.tripColumns, 1, `compact iPhone trip cards at ${width}`);
    assert.equal(layout.reportColumns, 3, `compact iPhone report cards at ${width}`);
    assert.equal(layout.photoColumns, 3, `compact iPhone photos at ${width}`);
    assert.ok(getContentWidth(width, layout.contentMaxWidth) > 0);
  }
  assert.equal(getResponsiveLayout(670).tripColumns, 2);
  assert.equal(getResponsiveLayout(670).photoColumns, 4);
  for (const width of [667, 744, 852]) {
    const layout = getResponsiveLayout(width);
    assert.equal(layout.isExpanded, true, `expanded or landscape width ${width}`);
    assert.equal(layout.tripColumns, 2, `expanded trip cards at ${width}`);
    assert.ok(getContentWidth(width, layout.contentMaxWidth) > 0);
  }
  assert.equal(getResponsiveLayout(820).reportColumns, 4);
  assert.equal(getResponsiveLayout(1200).tripColumns, 3);
  assert.equal(getContentWidth(1200, 1120), 1072);
  assert.equal(getContentWidth(Number.NaN), 0);
});

test('trip photo album orders by travel date, keeps legacy URI photos, and skips invalid media', async () => {
  const { buildTripPhotoGalleryItems } = await loadModule('lib/tripPhotoGallery.js');
  const trip = {
    id: 7,
    days: [
      { date: '2026.05.03', photos: [{ id: 'c', uri: 'file:///c.jpg' }, { id: 'bad', uri: '' }] },
      { date: '2026.05.01', photos: ['file:///a.jpg'] },
      { date: '2026.05.02', photos: [{ id: 'b', uri: 'file:///b.jpg' }] },
      { date: '2026.05.04', photos: [null, {}] },
    ],
  };
  const items = plain(buildTripPhotoGalleryItems(trip));
  assert.deepEqual(items.map(item => [item.uri, item.date, item.dayNumber]), [
    ['file:///a.jpg', '2026.05.01', 1],
    ['file:///b.jpg', '2026.05.02', 2],
    ['file:///c.jpg', '2026.05.03', 3],
  ]);
  assert.equal(new Set(items.map(item => item.key)).size, items.length);
  assert.equal(trip.days[0].photos.length, 2, 'gallery building does not mutate the trip');
});

test('photo imports group only valid EXIF capture dates and keep undated assets visible', async () => {
  const { groupPhotoAssetsByDate, photoCaptureDate } = await loadModule('lib/photoImportGrouping.js');
  assert.equal(photoCaptureDate({ exif: { DateTimeOriginal: '2026:04:09 18:34:12' } }), '2026.04.09');
  assert.equal(photoCaptureDate({ exif: { DateTimeOriginal: '2026:02:30 12:00:00' } }), null);
  const groups = groupPhotoAssetsByDate([
    { id: 'late', exif: { DateTimeOriginal: '2026:04:10 09:00:00' } },
    { id: 'missing' },
    { id: 'early', exif: { DateTimeOriginal: '2026:04:09 12:00:00' } },
  ]);
  assert.deepEqual(plain(groups.map(group => ({ date: group.date, ids: group.photos.map(photo => photo.id) }))), [
    { date: '2026.04.09', ids: ['early'] },
    { date: '2026.04.10', ids: ['late'] },
    { date: null, ids: ['missing'] },
  ]);
});

test('on-this-day chooses the newest past dated memory and ignores empty or future days', async () => {
  const { findOnThisDayMemory } = await loadModule('lib/onThisDay.js');
  const trips = [
    { id: 1, city: 'Kyoto', days: [{ date: '2025.04.09', memos: [{ text: 'Spring walk' }], photos: [{ uri: 'local' }] }] },
    { id: 2, city: 'Paris', days: [{ date: '2024.04.09', memos: [], photos: [{ uri: 'local' }] }] },
    { id: 3, city: 'Future', days: [{ date: '2027.04.09', memos: [{ text: 'Future note' }] }] },
    { id: 4, city: 'Empty', days: [{ date: '2023.04.09', memos: [], photos: [] }] },
    { id: 5, city: 'Invalid', days: [{ date: '2025.02.30', memos: [{ text: 'Bad date' }] }] },
  ];
  assert.deepEqual(plain(findOnThisDayMemory(trips, new Date(2026, 3, 9))), {
    tripId: 1, city: 'Kyoto', emoji: '🌍', date: '2025.04.09', year: 2025,
    yearsAgo: 1, note: 'Spring walk', photoCount: 1, videoCount: 0, contentCount: 2,
  });
  assert.equal(findOnThisDayMemory(trips, new Date(2026, 3, 10)), null);
});

test('trip book HTML orders days, embeds supplied images, and escapes user text', async () => {
  const { buildTripBookHtml } = await loadModule('lib/tripBookHtml.js');
  const html = buildTripBookHtml({
    trip: { city: 'Kyoto <script>', country: 'Japan & Korea', emoji: '🌸', plannedDate: '2026.04.08', plannedEndDate: '2026.04.12' },
    days: [
      { date: '2026.04.10', memos: [{ text: 'Tea & gardens' }], bookPhotos: [{ base64: 'YWJj' }], videos: [{}] },
      { date: '2026.04.09', memos: [{ text: '<img src=x onerror=alert(1)>' }], bookPhotos: [{ base64: 'bad data' }] },
    ],
    labels: {
      language: 'en', title: city => `${city} Book`, untitled: 'Untitled', day: number => `Day ${number}`,
      notes: 'Notes', photos: 'Photos', videoCount: count => `${count} videos`,
      photoAlt: (city, date) => `${city} ${date}`, footer: 'WanderNote',
    },
  });
  assert.ok(html.indexOf('2026.04.09') < html.indexOf('2026.04.10'));
  assert.match(html, /2026\.04\.08 — 2026\.04\.12/);
  assert.match(html, /data:image\/jpeg;base64,YWJj/);
  assert.doesNotMatch(html, /<script>|<img src=x/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /1 videos/);
  assert.doesNotMatch(html, /file:\/\//);
});

test('local archive round-trips media references and rejects incompatible or broken archives', async () => {
  const archive = await loadModule('lib/localArchiveFormat.js');
  const trips = [{ id: 1, city: 'Kyoto', days: [{ date: '2026.01.01', memos: [], photos: ['file:///photo.jpg'], videos: [{ id: 2, uri: 'file:///clip.mp4' }] }] }];
  const media = [
    { uri: 'file:///photo.jpg', name: 'photo.jpg', size: 3, md5: '0123456789abcdef0123456789abcdef', base64: 'YWJj' },
    { uri: 'file:///clip.mp4', name: 'clip.mp4', size: 1, md5: 'abcdef0123456789abcdef0123456789', base64: 'eA==' },
  ];
  const document = archive.createLocalArchiveDocument({ trips, memos: [{ id: 8, items: [] }], nickname: 'Traveler', avatarUri: null, media, createdAt: '2026-10-29T00:00:00.000Z' });
  const preview = archive.validateLocalArchiveDocument(document);
  assert.equal(preview.trips[0].days[0].photos[0], 'wnarchive-media://media-1');
  assert.equal(preview.trips[0].days[0].videos[0].uri, 'wnarchive-media://media-2');
  assert.equal(preview.nickname, 'Traveler');
  assert.deepEqual(plain(archive.restoreArchiveMediaUris(preview.trips, { 'media-1': 'file:///new-photo.jpg', 'media-2': 'file:///new-clip.mp4' }))[0].days[0].photos, ['file:///new-photo.jpg']);
  assert.deepEqual(trips[0].days[0].photos, ['file:///photo.jpg']);
  assert.throws(() => archive.validateLocalArchiveDocument({ ...document, schemaVersion: 2 }), /Unsupported archive/);
  assert.throws(() => archive.validateLocalArchiveDocument({ ...document, trips: [{ id: 1, city: 'Kyoto', days: [{ date: '2026.01.01', memos: [], photos: ['file:///old-device.jpg'] }] }] }), /unsupported media/);
});

test('local archive errors distinguish invalid format, unavailable media, and size limits', async () => {
  const { localArchiveErrorKey } = await loadModule('lib/localArchiveErrors.js');
  assert.equal(localArchiveErrorKey(new Error('Unsupported archive format')), 'profile_archive_invalid');
  assert.equal(localArchiveErrorKey(new Error('Archive media is unavailable')), 'profile_archive_media_unavailable');
  assert.equal(localArchiveErrorKey(new Error('Archive media exceeds supported size')), 'profile_archive_media_too_large');
  assert.equal(localArchiveErrorKey(new Error('Archive exceeds supported size')), 'profile_archive_too_large');
  assert.equal(localArchiveErrorKey(new Error('Unexpected file provider error')), 'profile_archive_failed');
});

test('local archive file flow packages media, shares one file, and stages imported media', async () => {
  const written = [];
  const stagedWrites = [];
  let shared;
  let pickedDocument;
  let checksumMismatch = false;
  class MockFile {
    constructor(...parts) { this.uri = parts.map(part => part.uri || String(part)).join('/'); }
    create() {}
    write(value) { written.push(value); }
    info() { return { size: written.at(-1)?.length || 0 }; }
    static async pickFileAsync() {
      return { info: () => ({ size: pickedDocument.length }), text: async () => pickedDocument };
    }
  }
  const { shareLocalArchive, pickLocalArchive, stageArchiveMedia, resolveArchiveMediaReferences, deleteStagedArchiveMedia } = await loadModule('lib/localArchiveFiles.js', {
    'expo-file-system': { File: MockFile, Paths: { cache: { uri: 'file:///cache' } } },
    'expo-file-system/legacy': {
      documentDirectory: 'file:///documents/',
      EncodingType: { Base64: 'base64' },
      async getInfoAsync() { return { exists: true, isDirectory: false, size: 3, md5: checksumMismatch ? 'ffffffffffffffffffffffffffffffff' : '0123456789abcdef0123456789abcdef' }; },
      async readAsStringAsync() { return 'YWJj'; },
      async makeDirectoryAsync() {},
      async writeAsStringAsync(uri, value) { stagedWrites.push([uri, value]); },
      async deleteAsync(uri) { stagedWrites.push(['deleted', uri]); },
    },
    'react-native': { Share: { async share(value) { shared = value; } } },
  });
  const trip = { id: 1, city: 'Kyoto', days: [{ date: '2026.01.01', memos: [], photos: [{ id: 7, uri: 'file:///documents/photo.jpg' }], videos: [] }] };
  await shareLocalArchive({ trips: [trip], memos: [{ id: 2, items: [] }], nickname: 'T', avatarUri: null, title: 'Archive' });
  assert.equal(shared.title, 'Archive');
  assert.match(shared.url, /wandernote-local-archive\.json$/);
  const document = JSON.parse(written[0]);
  assert.equal(document.trips[0].days[0].photos[0].uri, 'wnarchive-media://media-1');
  pickedDocument = written[0];
  const preview = await pickLocalArchive();
  assert.equal(preview.media.length, 1);
  const mediaStage = await stageArchiveMedia(preview.media);
  assert.equal(stagedWrites[0][1], 'YWJj');
  assert.equal(resolveArchiveMediaReferences(preview.trips, mediaStage.idToUri)[0].days[0].photos[0].uri, mediaStage.created[0]);
  await deleteStagedArchiveMedia(mediaStage.created);
  assert.deepEqual(stagedWrites.at(-1), ['deleted', mediaStage.created[0]]);
  checksumMismatch = true;
  await assert.rejects(stageArchiveMedia(preview.media), /integrity check/);
  assert.equal(stagedWrites.at(-1)[0], 'deleted', 'failed integrity checks remove staged media');
});

test('year report summary counts destinations and shares totals without exposing media paths', async () => {
  const { summarizeYearTrips, buildYearReportShareText } = await loadModule('lib/yearReportSummary.js');
  const stats = summarizeYearTrips([
    { country: 'Japan', days: [{ memos: [{ text: 'Noodles' }], photos: [{ uri: 'file:///private/photo.jpg' }] }] },
    { country: 'Japan', days: [{ memos: [], photos: [] }] },
    { country: 'Taiwan', days: [{ memos: [{ text: 'Night market' }], photos: [] }] },
  ]);
  assert.deepEqual(plain(stats), {
    tripCount: 3, dayCount: 3, memoCount: 2, photoCount: 1,
    countries: [['Japan', 2], ['Taiwan', 1]],
  });
  const message = buildYearReportShareText('2026', stats, {
    title: year => `${year} Travel Report`,
    tripCount: count => `Trips: ${count}`,
    countryCount: count => `Destinations: ${count}`,
    dayCount: count => `Days: ${count}`,
    memoCount: count => `Notes: ${count}`,
    photoCount: count => `Photos: ${count}`,
    countriesHeading: 'Visited destinations', source: 'WanderNote',
  });
  assert.match(message, /Japan: 2/);
  assert.match(message, /Taiwan: 1/);
  assert.doesNotMatch(message, /file:|private\/photo/);
  assert.deepEqual(plain(summarizeYearTrips([null, { country: 'Japan', days: [null, { memos: null, photos: null }] }])), {
    tripCount: 1, dayCount: 1, memoCount: 0, photoCount: 0, countries: [['Japan', 1]],
  });
});

test('trip expenses validate, normalize localized amounts, filter, sort, and total by currency', async () => {
  const { createTripExpense, filterTripExpenses, parseExpenseAmount, summarizeTripExpenses } = await loadModule('lib/tripExpenses.js');
  assert.equal(parseExpenseAmount('1,234.56'), 1234.56);
  assert.equal(parseExpenseAmount('1.234,56'), 1234.56);
  assert.equal(parseExpenseAmount('18,50'), 18.5);
  const expenses = [
    createTripExpense({ amount: '12,50', currency: 'EUR', category: 'food', date: '2026.08.03', note: 'Dinner' }),
    createTripExpense({ amount: '2000', currency: 'JPY', category: 'transport', date: '2026.08.01', note: 'Train' }),
    createTripExpense({ amount: '22.5', currency: 'EUR', category: 'food', date: '2026.08.02', note: 'Lunch' }),
  ];
  assert.deepEqual(plain(filterTripExpenses(expenses, { query: 'DIN', category: 'food' }).map(expense => expense.note)), ['Dinner']);
  assert.deepEqual(plain(filterTripExpenses(expenses, { sort: 'oldest' }).map(expense => expense.date)), ['2026.08.01', '2026.08.02', '2026.08.03']);
  assert.deepEqual(plain(filterTripExpenses(expenses, { sort: 'amount' }).map(expense => expense.amount)), [2000, 22.5, 12.5]);
  assert.deepEqual(plain(summarizeTripExpenses(expenses)), {
    totals: { EUR: 35, JPY: 2000 },
    categories: { EUR: { food: 35 }, JPY: { transport: 2000 } },
  });
  assert.throws(() => createTripExpense({ amount: '0', currency: 'USD', category: 'food', date: '2026.08.03' }), /greater than zero/);
});

test('daily expense summaries group by date and currency without converting currencies', async () => {
  const { summarizeExpensesByDay } = await loadModule('lib/tripExpenses.js');
  const summary = summarizeExpensesByDay([
    { date: '2026.08.02', amount: 12.5, currency: 'EUR' },
    { date: '2026.08.01', amount: 2000, currency: 'JPY' },
    { date: '2026.08.02', amount: 22.5, currency: 'EUR' },
    { date: '2026.08.02', amount: 10, currency: 'USD' },
    { date: 'invalid', amount: 99, currency: 'USD' },
    { date: '2026.08.02', amount: Infinity, currency: 'USD' },
  ]);
  assert.deepEqual(plain(summary), [
    { date: '2026.08.02', count: 3, totals: { EUR: 35, USD: 10 } },
    { date: '2026.08.01', count: 1, totals: { JPY: 2000 } },
  ]);
});

test('expense validation rejects rounded-zero, malformed, unsafe, and invalid-date values', async () => {
  const { createTripExpense, parseExpenseAmount } = await loadModule('lib/tripExpenses.js');
  const base = { currency: 'USD', category: 'food', date: '2026.10.28' };
  for (const amount of ['0.004', '0,004', '-1', '', 'abc', '0x10', '1e3', 'Infinity', '1,2,3', '999999999999999999']) {
    assert.throws(() => createTripExpense({ ...base, amount }), /greater than zero/);
  }
  assert.equal(createTripExpense({ ...base, amount: '1.005' }).amount, 1.01);
  assert.equal(createTripExpense({ ...base, amount: '0.01' }).amount, 0.01);
  assert.equal(parseExpenseAmount('1,234'), 1234);
  assert.equal(parseExpenseAmount('12 345,67'), 12345.67);
  assert.throws(() => createTripExpense({ ...base, amount: 10, date: '2026.02.30' }), /date/);
  assert.throws(() => createTripExpense({ ...base, amount: 10, category: 'invalid' }), /category/);
});

test('expense CSV preserves localized text, escapes cells, and neutralizes spreadsheet formulas', async () => {
  const { buildExpenseCsv } = await loadModule('lib/expenseCsv.js');
  const csv = buildExpenseCsv({
    tripName: 'Kyoto, Japan',
    headers: { trip: 'Trip', date: 'Date', category: 'Category', amount: 'Amount', currency: 'Currency', note: 'Note' },
    categoryLabels: { food: 'Food' },
    expenses: [
      { date: '2026.08.03', category: 'food', amount: 12.5, currency: 'EUR', note: 'Lunch, "special"' },
      { date: '2026.08.04', category: 'food', amount: 1, currency: 'USD', note: '=HYPERLINK("https://example.com")' },
    ],
  });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /"Kyoto, Japan","2026\.08\.03","Food","12\.50","EUR","Lunch, ""special"""/);
  assert.match(csv, /"Kyoto, Japan","2026\.08\.04","Food","1\.00","USD","'=HYPERLINK\(""https:\/\/example\.com""\)"/);
  assert.equal(csv.split('\r\n').length, 3);
});

test('day share summary contains localized notes and counts but never local media paths', async () => {
  const { buildDayShareText } = await loadModule('lib/dayShareText.js');
  const message = buildDayShareText({
    trip: { emoji: '🌸', city: 'Kyoto', country: 'Japan' },
    day: {
      date: '2026.04.10',
      memos: [
        { id: 1, text: 'Tried a small noodle shop', tag: '美食' },
        { id: 2, text: 'Walked under cherry blossoms', tag: 'scenery' },
      ],
      photos: [{ uri: 'file:///private/app/path/photo.jpg' }],
    },
    dayNumber: 2,
    labels: {
      dayHeading: (number, date) => `Day ${number} · ${date}`,
      photoCount: count => `${count} photos`,
      source: 'Shared from WanderNote',
      note: 'Note',
      tags: { food: 'Food', scenery: 'Scenery' },
    },
  });
  assert.match(message, /Kyoto Japan/);
  assert.match(message, /Day 2 · 2026\.04\.10/);
  assert.match(message, /Food: Tried a small noodle shop/);
  assert.match(message, /Scenery: Walked under cherry blossoms/);
  assert.match(message, /1 photos/);
  assert.doesNotMatch(message, /file:|private\/app\/path/);
});

test('day navigation sorts dates and returns adjacent records without mutating input', async () => {
  const { getDayNavigation } = await loadModule('lib/dayNavigation.js');
  const days = [{ date: '2026.04.12' }, { date: '2026.04.10' }, { date: '2026.04.11' }];
  const middle = getDayNavigation(days, '2026.04.11');
  assert.equal(middle.index, 1);
  assert.equal(middle.total, 3);
  assert.equal(middle.previous.date, '2026.04.10');
  assert.equal(middle.next.date, '2026.04.12');
  assert.equal(getDayNavigation(days, '2026.04.10').previous, null);
  assert.equal(getDayNavigation(days, '2026.04.12').next, null);
  assert.deepEqual(days.map(day => day.date), ['2026.04.12', '2026.04.10', '2026.04.11']);
});

test('trip share starts with a local recap, includes every dated note in order, and hides media paths', async () => {
  const { buildTripShareText } = await loadModule('lib/tripShareText.js');
  const message = buildTripShareText({
    trip: {
      emoji: '🌸', city: 'Kyoto', country: 'Japan', date: '2026.04.10', plannedEndDate: '2026.04.12',
      days: [
        { date: '2026.04.11', memos: [{ text: 'Temple at dusk', tag: 'scenery' }], photos: [] },
        { date: '2026.04.10', memos: [{ text: 'Noodle shop', tag: '美食' }], photos: [{ uri: 'file:///private/photo.jpg' }] },
      ],
    },
    labels: {
      tripDate: (date, endDate) => endDate ? `Trip date: ${date} – ${endDate}` : `Trip date: ${date}`,
      summary: counts => `Summary: ${counts.days} days · ${counts.notes} notes · ${counts.photos} photos · ${counts.videos} videos`,
      dayHeading: (number, date) => `Day ${number} · ${date}`,
      photoCount: count => `${count} photos`,
      source: 'From WanderNote', note: 'Note', tags: { food: 'Food', scenery: 'Scenery' },
    },
  });
  assert.match(message, /Summary: 2 days · 2 notes · 1 photos · 0 videos/);
  assert.match(message, /Trip date: 2026\.04\.10 – 2026\.04\.12/);
  assert.ok(message.indexOf('Day 1 · 2026.04.10') < message.indexOf('Day 2 · 2026.04.11'));
  assert.match(message, /Food: Noodle shop/);
  assert.match(message, /Scenery: Temple at dusk/);
  assert.match(message, /1 photos/);
  assert.doesNotMatch(message, /file:|private\/photo/);
});

test('trip highlights sharing includes only favorited notes and handles trips with no highlights', async () => {
  const { buildTripHighlightsText } = await loadModule('lib/tripShareText.js');
  const labels = {
    tripDate: date => `Trip date: ${date}`,
    dayHeading: (number, date) => `Day ${number} · ${date}`,
    highlightsHeading: 'Highlights', noHighlights: 'No favorites selected.',
    source: 'From WanderNote', note: 'Note', tags: { scenery: 'Scenery' },
  };
  const trip = {
    city: 'Kyoto', date: '2026.04.10',
    days: [
      { date: '2026.04.11', memos: [{ text: 'Private unstarred note', isFavorite: false }, { text: 'Temple at dusk', isFavorite: true, tag: 'scenery' }] },
      { date: '2026.04.10', memos: [{ text: 'Noodle shop', isFavorite: true }] },
    ],
  };
  const message = buildTripHighlightsText({ trip, labels });
  assert.ok(message.indexOf('Day 1 · 2026.04.10') < message.indexOf('Day 2 · 2026.04.11'));
  assert.match(message, /Scenery: Temple at dusk/);
  assert.match(message, /Note: Noodle shop/);
  assert.doesNotMatch(message, /Private unstarred note|file:|private\/photo/);
  const empty = buildTripHighlightsText({ trip: { ...trip, days: [{ date: '2026.04.10', memos: [{ text: 'Not selected' }] }] }, labels });
  assert.match(empty, /No favorites selected/);
  assert.doesNotMatch(empty, /Not selected/);
});

function visit(node, callback) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') callback(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => visit(child, callback));
    else if (value && typeof value === 'object') visit(value, callback);
  }
}

function appGraph() {
  const visited = new Set();
  const translations = new Set();
  function walk(file) {
    if (visited.has(file)) return;
    visited.add(file);
    assert.doesNotMatch(file, /(?:AuthScreen|PaywallScreen|supabase|claude|sync\.js|accountDeletion|purchases)/);
    const ast = parse(read(file), { sourceType: 'module', plugins: ['jsx', 'typescript'] });
    visit(ast, node => {
      if (node.type === 'CallExpression' && node.callee.name === 't' && node.arguments[0]?.type === 'StringLiteral') {
        translations.add(node.arguments[0].value);
      }
      let specifier;
      if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type)) specifier = node.source?.value;
      if (node.type === 'CallExpression' && node.callee.name === 'require') {
        assert.equal(node.arguments[0]?.type, 'StringLiteral', 'no hidden dynamic require');
        specifier = node.arguments[0].value;
      }
      if (!specifier) return;
      assert.doesNotMatch(specifier, /supabase|purchases|revenuecat|claude|admob|google-mobile-ads/i);
      if (!specifier.startsWith('.')) return;
      const base = path.posix.join(path.posix.dirname(file), specifier);
      const resolved = [base, `${base}.js`, `${base}.ts`, `${base}/index.js`]
        .find(candidate => fs.existsSync(path.join(root, candidate)) && fs.statSync(path.join(root, candidate)).isFile());
      assert.ok(resolved, `resolve ${file}: ${specifier}`);
      if (/\.[jt]sx?$/.test(resolved)) walk(resolved);
    });
  }
  walk('App.js');
  return { visited, translations };
}

test('runtime graph cannot reach login, backend, online AI, purchases or ad SDKs', () => {
  const { visited, translations } = appGraph();
  assert.ok(visited.has('lib/localData.js'));
  const reportScreen = read('screens/YearReportScreen.js');
  const reportAst = parse(reportScreen, { sourceType: 'module', plugins: ['jsx'] });
  const reportText = [];
  visit(reportAst, node => { if (node.type === 'JSXText') reportText.push(node.value.trim()); });
  assert.ok(reportText.every(text => !/[\u3400-\u9fff]/.test(text)), 'year report user-facing copy must be localized');
  assert.doesNotMatch(read('screens/ProfileScreen.js'), /ENABLE_YEAR_REPORT/);
  const manifest = JSON.parse(read('package.json'));
  assert.equal(manifest.dependencies?.['@supabase/supabase-js'], undefined);
  assert.equal(fs.existsSync(path.join(root, 'lib/supabase.js')), false);
  assert.equal(fs.existsSync(path.join(root, 'supabase/config.toml')), false);
  for (const key of translations) assert.doesNotMatch(key, /^paywall_|profile_(?:pro|upgrade)|alert_pro_limit|memo_free_packing_limit/);
  for (const file of ['App.js', 'screens/HomeScreen.js', 'screens/MemoScreen.js', 'screens/ProfileScreen.js']) {
    assert.doesNotMatch(read(file), /FREE_TRIP_LIMIT|FREE_PACKING_LIMIT|isPro|freeTripLimit/);
  }
});

test('every locale has unique keys, local notices, and no online-AI promises in visible drafts', () => {
  const { translations } = appGraph();
  for (const locale of ['en', 'zh', 'ja', 'ko', 'fr', 'es', 'th']) {
    const ast = parse(read(`i18n/${locale}.js`), { sourceType: 'module' });
    const properties = ast.program.body.find(n => n.type === 'ExportDefaultDeclaration').declaration.properties;
    const dictionary = new Map();
    for (const p of properties) {
      const key = p.key.name || p.key.value;
      assert.doesNotMatch(key, /^(?:profile_(?:filter|feature_photo_filter)|photo_filter_|filter_desc_|filter_(?:original|vintage|film|bw|fade|vivid|cool|warm|dramatic|matte)$)/, `${locale}: removed photo filter copy must not return`);
      assert.ok(!dictionary.has(key), `${locale}: duplicate ${key}`);
      dictionary.set(key, p.value.value);
    }
    for (const key of ['local_storage_title', 'local_storage_notice', 'local_save_failed_desc', 'local_load_failed', 'local_media_failed', 'home_on_this_day', 'home_on_this_day_years', 'home_on_this_day_photos', 'home_on_this_day_open', 'trip_photo_album', 'trip_album_count', 'trip_album_photo_count', 'trip_album_day_caption', 'trip_photo_import', 'trip_photo_import_desc', 'trip_photo_import_review', 'trip_photo_import_undated', 'trip_photo_import_undated_date', 'trip_photo_import_note', 'trip_photo_import_confirm', 'trip_photo_import_done', 'trip_photo_import_count', 'trip_photo_importing', 'trip_photo_import_failed', 'trip_book_export', 'trip_book_export_desc', 'trip_book_export_title', 'trip_book_exporting', 'trip_book_export_failed', 'trip_book_no_content', 'trip_book_title', 'trip_book_day', 'trip_book_notes', 'trip_book_photos', 'trip_book_videos', 'trip_book_footer', 'trip_timeline_videos', 'trip_timeline_favorites', 'trip_timeline_video_count', 'expense_export', 'expense_export_title', 'expense_export_trip', 'expense_export_failed', 'expense_by_day', 'expense_day_records', 'profile_local_archive', 'profile_archive_title', 'profile_archive_description', 'profile_archive_export', 'profile_archive_import', 'profile_archive_preview', 'profile_archive_replace_warning', 'profile_archive_confirm', 'profile_archive_done_title', 'profile_archive_done_message', 'profile_archive_failed', 'profile_archive_invalid', 'profile_archive_too_large', 'profile_archive_media_too_large', 'profile_archive_media_unavailable', 'report_screen_title', 'report_hero_title', 'report_hero_summary', 'report_empty', 'report_stat_trips', 'report_stat_countries', 'report_stat_days', 'report_stat_notes', 'report_stat_photos', 'report_stat_videos', 'report_destinations', 'report_trips', 'report_trip_meta_days', 'report_trip_meta_notes', 'report_months', 'report_busiest_month', 'report_tag_analysis', 'report_tag_count', 'report_quote_empty', 'report_quote_few', 'report_quote_some', 'report_quote_many', 'report_year_footer', 'memo_share_list', 'memo_share_progress', 'memo_share_later']) {
      assert.ok(dictionary.get(key)?.length > 0, `${locale}: ${key}`);
    }
    assert.ok(dictionary.get('trip_share_summary')?.length > 0, `${locale}: trip_share_summary`);
    for (const key of ['trip_share_highlights_desc', 'trip_share_no_favorites', 'trip_dates_title', 'trip_return_date', 'trip_remove_return_date', 'trip_return_must_follow_departure', 'trip_date_range', 'trip_duration_label', 'trip_day_of_total']) {
      assert.ok(dictionary.get(key)?.length > 0, `${locale}: ${key}`);
    }
    for (const key of translations) {
      if (/^ai_|^memo_ai_|^onboarding_[34]_/.test(key)) {
        assert.doesNotMatch(dictionary.get(key) || '', /\bAI\b|人工智能|人工智慧|인공지능|ปัญญาประดิษฐ์/i, `${locale}: ${key}`);
      }
    }
  }
});
