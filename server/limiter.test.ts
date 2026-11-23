import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter } from './limiter.ts';

test('requests beyond the per-minute budget wait for the window to clear', async () => {
  let t = 0;
  const slept: number[] = [];
  const lim = new RateLimiter(2, () => t, async (ms) => {
    slept.push(ms);
    t += ms;
  });
  await lim.acquire();
  await lim.acquire();
  await lim.acquire(); // third must wait ~60s
  assert.equal(slept.length, 1);
  assert.ok(slept[0] >= 59_000 && slept[0] <= 61_000);
});

test('a budget of 0 disables the limiter', async () => {
  const lim = new RateLimiter(0);
  await lim.acquire();
  await lim.acquire();
});
