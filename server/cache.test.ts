import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLessonCacheKey, getCachedLesson, normalizeTopic, setCachedLesson } from './cache.ts';

test('rephrased topics share a key; grade and language do not', () => {
  const k = (topic: string, gradeLevel = 'high_school', lang = 'en') =>
    buildLessonCacheKey({ topic, gradeLevel, lang, tier: 'x' });
  assert.equal(normalizeTopic('How does Binary Search work?'), 'binary search');
  assert.equal(k('How does binary search work?'), k('binary search'));
  assert.equal(k('Why is the sky blue?'), k('why is the sky blue'));
  assert.notEqual(k('binary search'), k('binary search', 'university'));
  assert.notEqual(k('binary search'), k('binary search', 'high_school', 'ur'));
});

test('a saved lesson comes back for the same topic (fake Supabase REST)', async () => {
  process.env.SUPABASE_URL = 'https://fake.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  const rows = new Map<string, Record<string, unknown>>();
  globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const key = url.searchParams.get('key')?.replace('eq.', '');
    if (init.method === 'POST') {
      const body = JSON.parse(String(init.body));
      rows.set(body.key, { hits: 0, ...body });
      return new Response(null, { status: 201 });
    }
    if (init.method === 'PATCH') return new Response(null, { status: 204 });
    return Response.json(key && rows.has(key) ? [rows.get(key)] : []);
  }) as typeof fetch;

  const key = buildLessonCacheKey({ topic: 'why is the sky blue', gradeLevel: 'high_school', lang: 'en' });
  assert.equal(await getCachedLesson(key), null);
  await setCachedLesson(key, {
    topic: 'why is the sky blue', title: 'Sky', gradeLevel: 'high_school', lang: 'en', tier: 't',
    plan: null, scenes: [{ say: 'hi' }], studyPack: null,
  });
  const again = await getCachedLesson(buildLessonCacheKey({ topic: 'Why is the sky blue?', gradeLevel: 'high_school', lang: 'en' }));
  assert.equal(again?.title, 'Sky');
  assert.deepEqual(again?.scenes, [{ say: 'hi' }]);
});
