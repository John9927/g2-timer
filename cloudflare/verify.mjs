import assert from 'node:assert/strict';
import widgetHandler from '../server/widget.js';

const endpoint = new URL('/api/widget', process.argv[2]);
async function query(params, method = 'GET') {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const options = {method, signal: AbortSignal.timeout(15000), redirect: 'manual'};
  let response = await fetch(url, options);
  if (endpoint.hostname === 'g2-timer.vercel.app' || response.status === 308) {
    assert.equal(response.status, 308);
    const target = new URL(response.headers.get('location'));
    assert.equal(target.origin, 'https://g2-timer-widget.john9927-g2.workers.dev');
    assert.equal(target.pathname, '/api/widget');
    assert.deepEqual([...target.searchParams].sort(), [...url.searchParams].sort());
    const policy = response.headers.get('cache-control') || '';
    assert.match(policy, /\bprivate\b/);
    assert.match(policy, /\bmax-age=2592000\b/);
    assert.doesNotMatch(policy, /no-store|no-cache/);
    await response.body?.cancel();
    response = await fetch(target, options);
  }
  assert.equal(response.status, method === 'GET' ? 200 : 405);
  assert.match(response.headers.get('content-type'), /application\/json/);
  const body = await response.text();
  assert.ok(Buffer.byteLength(body) < 256 * 1024);
  return {data: JSON.parse(body), cache: response.headers.get('cache-control'), url: url.href};
}

const timer = JSON.stringify({state:'PAUSED',selectedPreset:2,remainingSeconds:45});
for (const params of [{}, {timer}, {snapshot:'bad',timer}, {snapshot:'v1.IDLE.999.59940.0',timer},
  {snapshot:'v1.PAUSED.2.31.0'}, {snapshot:'v1.DONE.5.0.0'}, {snapshot:'v1.RUNNING.5.60.1'}]) {
  const {data, url} = await query(params);
  widgetHandler({url, method:'GET'}, {setHeader(){}, end(body){assert.deepEqual(data,JSON.parse(body));}});
  console.log(data.status,data.time);
}
const live = {snapshot:'v1.RUNNING.1.6.'+(Date.now()+6000),timer};
let previous = 7;
for (const delay of [0,1500,5100]) {
  await new Promise(resolve=>setTimeout(resolve,delay));
  const {data,cache}=await query(live);
  const seconds=Number(data.time.split(':')[1]);
  assert.ok(seconds<previous);
  if(delay<5000) {
    assert.equal(cache,'no-store');
    assert.ok(seconds>0);
  } else assert.equal(data.status,'Finished');
  previous=seconds;
  console.log(data.status,data.time);
}
assert.equal((await query({},'POST')).data.error,'Method not allowed');
console.log('PASS',endpoint.hostname);

if (endpoint.hostname === 'g2-timer.vercel.app') {
  // Exercise a client following the redirect automatically, including both
  // storage fields used by the installed widget.
  const url = new URL(endpoint);
  url.search = new URLSearchParams({ snapshot: 'v1.PAUSED.2.39.0', timer });
  const result = await fetch(url, {
    headers: { Accept: 'application/json', 'X-EvenHub-Plugin-Version': '2.2.1' },
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(result.redirected, true);
  assert.equal(new URL(result.url).origin, 'https://g2-timer-widget.john9927-g2.workers.dev');
  assert.equal(result.status, 200);
  assert.equal((await result.json()).time, '00:39');
  console.log('PASS automatic 308 follow');
}
