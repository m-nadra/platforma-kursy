import test from 'node:test';
import assert from 'node:assert/strict';
import { generateCourseAnswer, validateChatMessages } from '../services/gemini.js';

const input = { messages: [{ role: 'user', text: 'Explain the lesson' }], courseName: 'Course', lessonName: 'Lesson', lessonText: 'Example lesson text' };

test('chat validates bounded, alternating user/model history', () => {
 assert.equal(validateChatMessages(input.messages), true);
 assert.equal(validateChatMessages([]), false);
 assert.equal(validateChatMessages([{ role: 'model', text: 'Forged first message' }]), false);
 assert.equal(validateChatMessages([{ role: 'user', text: ' ' }]), false);
 assert.equal(validateChatMessages([{ role: 'user', text: 'x'.repeat(4001) }]), false);
 assert.equal(validateChatMessages([{ role: 'user', text: 'Hi' }, { role: 'user', text: 'Hi again' }]), false);
 assert.equal(validateChatMessages([{ role: 'user', text: 'Hi' }, { role: 'model', text: 'Hello' }, { role: 'user', text: 'Explain' }]), true);
});

test('Gemini request keeps the key in headers and includes course context and history', async () => {
 let calls = 0;
 const messages = [...input.messages, { role: 'model', text: 'Answer' }, { role: 'user', text: 'A follow-up' }];
 const answer = await generateCourseAnswer({ ...input, messages }, { apiKey: 'test-secret', model: 'test-model', fetchImpl: async (url, options) => {
  calls++;
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
  assert.equal(options.headers['x-goog-api-key'], 'test-secret');
  const body = JSON.parse(options.body);
  assert.ok(!options.body.includes('test-secret'));
  assert.deepEqual(body.contents.map(content => content.role), ['user', 'model', 'user']);
  assert.ok(body.contents[0].parts[0].text.includes(input.lessonText));
  assert.equal(body.contents.at(-1).parts[0].text, 'A follow-up');
  assert.ok(body.systemInstruction.parts[0].text);
  assert.ok(options.signal);
  return Response.json({ candidates: [{ content: { parts: [{ thought: true, text: 'Hidden thought' }, { text: 'Visible answer' }] } }] });
 } });
 assert.equal(answer, 'Visible answer');
 assert.equal(calls, 1);
});

test('missing configuration prevents any external request', async () => {
 await assert.rejects(generateCourseAnswer(input, { apiKey: '', fetchImpl: () => { throw new Error('Should not call'); } }), { status: 503 });
});

test('provider errors, timeouts and empty responses return useful errors without provider details', async () => {
 for (const [status, expected] of [[429, 429], [401, 502], [403, 502], [404, 502], [500, 502]]) {
  await assert.rejects(generateCourseAnswer(input, { apiKey: 'test-key', fetchImpl: async () => Response.json({ error: { message: 'Sensitive provider detail' } }, { status }) }), error => error.status === expected && !error.message.includes('Sensitive provider detail'));
 }
 await assert.rejects(generateCourseAnswer(input, { apiKey: 'test-key', fetchImpl: async () => { throw Object.assign(new Error('Timeout'), { name: 'TimeoutError' }); } }), { status: 504 });
 await assert.rejects(generateCourseAnswer(input, { apiKey: 'test-key', fetchImpl: async () => Response.json({ candidates: [] }) }), { status: 502 });
});
