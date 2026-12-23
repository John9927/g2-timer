import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './server/widget.js';
import { renderWidgetDigits } from './server/widgetDigits.js';

function get(params, method = 'GET') {
  const res = {
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    end(body) { this.body = JSON.parse(body); },
  };
  handler({ method, url: '/api/widget?' + new URLSearchParams(params) }, res);
  return res;
}

test('stable responses allow client and CDN reuse without mixing presets', () => {
  for (const [snapshot, time] of [
    ['', '--:--'], ['v1.IDLE.5.300.0', '05:00'], ['v1.PAUSED.5.59.0', '00:59'],
    ['v1.DONE.5.0.0', '00:00'], ['v1.RUNNING.5.300.1', '00:00'],
    ['v1.IDLE.999.59940.0', '999:00'],
  ]) {
    const res = get({ snapshot });
    assert.equal(res.body.time, time);
    assert.match(res.headers['Cache-Control'], /max-age=3600, s-maxage=86400/);
    const repeated = get({ snapshot }).body;
    for (const [key, value] of Object.entries(renderWidgetDigits(time))) {
      assert.equal(repeated[key], value);
    }
  }
});

test('same URL counts down across refreshes and finishes exactly on deadline', t => {
  t.mock.method(Date, 'now', () => 100000);
  const timer = JSON.stringify({state:'RUNNING', selectedPreset:5, remainingSeconds:120, savedAt:100000});
  for (const args of [{snapshot:'v1.RUNNING.5.120.220000'}, {timer}, {snapshot:'invalid',timer}]) {
    for (const [now, time] of [[100000,'02:00'], [160000,'01:00'], [219999,'00:01'], [220000,'00:00']]) {
      Date.now.mock.mockImplementation(() => now);
      const res = get(args);
      assert.equal(res.body.time, time);
      if (now < 220000) assert.equal(res.headers['Cache-Control'], 'no-store');
      else assert.equal(res.body.status, 'Finished');
    }
  }
});

test('invalid methods and ambiguous parameters never enter shared cache', () => {
  assert.equal(get({}, 'POST').statusCode, 405);
  assert.equal(get({}, 'POST').headers['Cache-Control'], 'no-store');
  assert.equal(get('snapshot=a&snapshot=b').headers['Cache-Control'], 'no-store');
});
