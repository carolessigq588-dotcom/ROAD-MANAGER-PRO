import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

const app = await readFile('app.js', 'utf8');
const initialState = app.slice(app.indexOf('let cloudClient=null;'), app.indexOf('function cloudPayload('));
const startup = app.slice(app.indexOf('function setCloudMessage('), app.indexOf("$('saveCloudConfig').onclick"));
const loader = await readFile('supabase-loader.js', 'utf8');
const window = new EventTarget();
const context = createContext({
  window, Event, CustomEvent, atob, clearTimeout, $: () => null,
  navigator: { onLine: true }, localStorage: { getItem: () => null },
  setTimeout: (callback, delay) => setTimeout(callback, Math.min(delay, 20))
});
const inspect = expression => runInContext(expression, context);
inspect(initialState + startup);
let loadAttempts = 0;
window.loadRoadSupabase = () => { loadAttempts++; throw new Error('Missing script'); };
await inspect('initCloud()');
assert.equal(inspect('cloudState.phase'), 'disabled');
assert.equal(loadAttempts, 0);

window.REP_CONFIG = {supabaseUrl: 'https://startup-test.supabase.co', supabaseKey: 'sb_publishable_' + 'x'.repeat(32)};
await inspect('initCloud()');
assert.equal(inspect('cloudState.phase'), 'failed');
assert.equal(inspect('cloudState.issue'), 'connection');
assert.equal(window.ROAD_CLOUD_CLIENT, null);

let sessionCheck = () => new Promise(() => {});
let subscribers = 0;
let stateListener;
const client = {auth: {
  getSession: () => sessionCheck(),
  onAuthStateChange: callback => {
    subscribers++;
    stateListener = callback;
    return {data:{subscription:{unsubscribe(){ subscribers--; }}}};
  }
}};
window.loadRoadSupabase = async () => ({ createClient: () => client });
const first = inspect('initCloud()');
assert.equal(inspect('cloudState.phase'), 'loading');
assert.equal(inspect('initCloud()'), first);
await first;
assert.equal(inspect('cloudState.phase'), 'failed');
assert.equal(inspect('cloudState.issue'), 'timeout');

context.navigator.onLine = false;
sessionCheck = async () => ({error: new Error('Failed to fetch')});
await inspect('initCloud()');
assert.equal(inspect('cloudState.issue'), 'offline');
context.navigator.onLine = true;
sessionCheck = async () => ({data:{session:{user:{id:'user-after-retry'}}}});
await inspect('initCloud()');
assert.equal(inspect('cloudState.phase'), 'ready');
assert.equal(inspect('cloudState.user.id'), 'user-after-retry');
assert.equal(subscribers, 1);
assert.equal(window.ROAD_CLOUD_CLIENT, client);

stateListener('INITIAL_SESSION', null);
await new Promise(resolve => setTimeout(resolve, 5));
assert.equal(inspect('cloudState.user.id'), 'user-after-retry');
stateListener('SIGNED_OUT', null);
assert.equal(inspect('cloudState.user.id'), 'user-after-retry');
await new Promise(resolve => setTimeout(resolve, 5));
assert.equal(inspect('cloudState.user'), null);

const loaderWindow = {};
let appended = 0;
let removed = 0;
let sdkAvailable = false;
const loaderContext = createContext({
  window: loaderWindow, clearTimeout, setTimeout: callback => setTimeout(callback, 5),
  document: {
    createElement: () => ({remove: () => { removed++; }}),
    head: {appendChild: script => {
      appended++;
      if (sdkAvailable) {
        loaderWindow.supabase = {createClient(){}};
        script.onload();
      }
    }}
  }
});
runInContext(loader, loaderContext);
const initialLoad = loaderWindow.loadRoadSupabase();
assert.equal(loaderWindow.loadRoadSupabase(), initialLoad);
await assert.rejects(initialLoad, /could not be loaded/);
assert.equal(appended, 4);
assert.equal(removed, 4);
sdkAvailable = true;
assert.equal(await loaderWindow.loadRoadSupabase(), loaderWindow.supabase);
assert.equal(appended, 5);
console.log('Cloud startup tests passed: local-only startup, stalled SDK and session, offline error, retry, one subscription, and deferred sign-out.');
