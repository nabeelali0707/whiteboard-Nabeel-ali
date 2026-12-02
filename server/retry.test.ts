import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isQuotaError, quotaRetryDelaySeconds, withRetry } from './orchestrator.ts';

test('quota errors are detected and their retry delay parsed', () => {
  const e = new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","details":[{"retryDelay":"23s"}]}}');
  assert.equal(isQuotaError(e), true);
  assert.equal(quotaRetryDelaySeconds(e), 23);
  assert.equal(isQuotaError(new Error('503 UNAVAILABLE')), false);
});

test('a long quota delay fails fast without retrying', async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(async () => {
      calls++;
      throw new Error('429 RESOURCE_EXHAUSTED retryDelay":"45s"');
    })
  );
  assert.equal(calls, 1);
});

test('503 is retried up to the cap', async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(async () => {
      calls++;
      throw Object.assign(new Error('unavailable'), { status: 503 });
    }, undefined, 2)
  );
  assert.equal(calls, 2);
});
