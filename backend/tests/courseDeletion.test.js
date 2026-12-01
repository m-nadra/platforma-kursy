import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { access } from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import coursesRouter from '../routes/courses.js';
import { createCourseChatRouter } from '../routes/courseChat.js';
import { generateAccessToken } from '../auth/jwt.js';
import { query, queryOne, closePool } from '../db/pool.js';
import { createCourse, createCategory } from '../db/courses.js';
import { createUser, deleteUser } from '../db/users.js';
import { deleteCourse } from '../services/courseDeletion.js';
import { parseCourseImage, saveCourseImage, removeCourseImage } from '../services/courseImage.js';

test('creating a course does not enroll its author; only the author can delete it', async () => {
 const suffix = randomUUID().slice(0, 8);
 const users = [];
 const courseIds = [];
 let category;
 let thumbnail;
 let server;
 try {
  for (const role of ['author', 'other']) {
   users.push(await createUser({ nazwa: `delete_${role}_${suffix}`, email: `${role}_${suffix}@example.test`, password: randomUUID() }));
  }
  const [author, other] = users;
  category = await createCategory(`Delete test ${suffix}`);
  thumbnail = parseCourseImage('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQkAAAAASUVORK5CYII=');
  await saveCourseImage(thumbnail);
  for (const user of users) courseIds.push(await createCourse({ nazwa: `Course ${suffix}`, idKategoria: category.id_kategoria_kursu, idAutor: user.id_uzytkownik, obraz: user === author ? thumbnail.filename : null }));
  const [id, unrelatedId] = courseIds;
  assert.equal(await queryOne('SELECT 1 FROM uzytkownicy_kursy WHERE id_kurs = :id', { id }), null);
  await query('INSERT INTO uzytkownicy_kursy (id_uzytkownik, id_kurs, data_zapisania, data_modyfikacji) VALUES (:uid, :id, NOW(), NOW())', { uid: other.id_uzytkownik, id });
  const chapter = await query('INSERT INTO rozdzialy (nazwa, kolejnosc, id_kurs) VALUES (:name, 1, :id)', { name: 'Chapter', id });
  const materialSub = await query("INSERT INTO podrozdzialy (nazwa, rodzaj, kolejnosc, id_rozdzial) VALUES ('Content', 'material', 1, :id)", { id: chapter.insertId });
  const testSub = await query("INSERT INTO podrozdzialy (nazwa, rodzaj, kolejnosc, id_rozdzial) VALUES ('Test', 'test', 2, :id)", { id: chapter.insertId });
  const material = await query("INSERT INTO materialy (rodzaj, kolejnosc, zawartosc, id_podrozdzial) VALUES ('tekst', 1, 'Example', :id)", { id: materialSub.insertId });
  await query('INSERT INTO zakonczone_podrozdzialy (id_uzytkownik, id_podrozdzial) VALUES (:uid, :id)', { uid: other.id_uzytkownik, id: materialSub.insertId });
  const quiz = await query('INSERT INTO testy (id_podrozdzial) VALUES (:id)', { id: testSub.insertId });
  const question = await query("INSERT INTO pytania (tresc, id_test) VALUES ('Question', :id)", { id: quiz.insertId });
  const answer = await query("INSERT INTO odpowiedzi (tresc, czy_poprawna, id_pytanie) VALUES ('Answer', 1, :id)", { id: question.insertId });
  const attempt = await query('INSERT INTO testy_podejscia (id_uzytkownik, id_test, ile_poprawnych, data_podejscia) VALUES (:uid, :id, 1, NOW())', { uid: other.id_uzytkownik, id: quiz.insertId });
  await query('INSERT INTO podejscie_odpowiedz (id_testy_podejscia, id_odpowiedz) VALUES (:attempt, :answer)', { attempt: attempt.insertId, answer: answer.insertId });

  const app = express();
  app.use(express.json());
  app.use('/api/courses', coursesRouter);
  const chatCalls = [];
  app.use('/api/courses', createCourseChatRouter({ answer: async context => { chatCalls.push(context); return 'Test answer'; } }));
  server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  const base = `http://127.0.0.1:${server.address().port}/api/courses`;
  const headers = user => ({ Authorization: `Bearer ${generateAccessToken({ id: user.id_uzytkownik })}` });
  const chat = (user, body) => fetch(`${base}/${id}/chat`, { method: 'POST', headers: { ...(user ? headers(user) : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const chatQuestion = { messages: [{ role: 'user', text: 'Explain this lesson' }], subchapterId: materialSub.insertId };
  assert.equal((await chat(null, chatQuestion)).status, 401);
  assert.equal((await chat(author, chatQuestion)).status, 403);
  assert.equal((await chat(other, { messages: [] })).status, 400);
  assert.equal((await chat(other, { ...chatQuestion, subchapterId: 2147483647 })).status, 400);
  assert.equal(chatCalls.length, 0);
  const chatResponse = await chat(other, chatQuestion);
  assert.equal(chatResponse.status, 200);
  assert.equal((await chatResponse.json()).text, 'Test answer');
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].courseName, `Course ${suffix}`);
  assert.equal(chatCalls[0].lessonName, 'Content');
  assert.equal(chatCalls[0].lessonText, 'Example');
  assert.equal((await fetch(`${base}/${id}/content`)).status, 401);
  assert.equal((await fetch(`${base}/invalid/content`, { headers: headers(author) })).status, 400);
  assert.equal((await fetch(`${base}/2147483647/content`, { headers: headers(author) })).status, 404);
  assert.equal((await fetch(`${base}/${id}/content`, { headers: headers(author) })).status, 403);
  const contentResponse = await fetch(`${base}/${id}/content`, { headers: headers(other) });
  assert.equal(contentResponse.status, 200);
  const content = (await contentResponse.json()).course;
  assert.equal(content.postep, 50);
  assert.equal(content.rozdzialy.length, 1);
  assert.equal(content.rozdzialy[0].id_rozdzial, chapter.insertId);
  assert.deepEqual(content.rozdzialy[0].podrozdzialy.map(sub => sub.id_podrozdzial), [materialSub.insertId, testSub.insertId]);
  assert.equal(content.rozdzialy[0].podrozdzialy[0].materialy[0].zawartosc, 'Example');
  assert.equal((await fetch(`${base}/${id}/editor`, { headers: headers(other) })).status, 403);
  assert.equal((await fetch(`${base}/${id}/editor`, { method: 'PUT', headers: { ...headers(other), 'Content-Type': 'application/json' }, body: JSON.stringify({ ...content, nazwa: 'Unauthorized edit' }) })).status, 403);
  const unchangedContent = (await (await fetch(`${base}/${id}/content`, { headers: headers(other) })).json()).course;
  assert.deepEqual(unchangedContent, content);
  const authorCreated = await (await fetch(`${base}/created`, { headers: headers(author) })).json();
  const authorEnrolled = await (await fetch(`${base}/enrolled`, { headers: headers(author) })).json();
  assert.ok(authorCreated.courses.some(course => course.id_kurs === id));
  assert.ok(!authorEnrolled.ids.includes(id));
  assert.equal((await fetch(`${base}/${id}/enroll`, { method: 'POST', headers: headers(author) })).status, 201);
  const afterEnrollment = await (await fetch(`${base}/enrolled`, { headers: headers(author) })).json();
  assert.ok(afterEnrollment.ids.includes(id));
  assert.equal((await fetch(`${base}/${id}/content`, { headers: headers(author) })).status, 200);
  const authorContent = (await (await fetch(`${base}/${id}/content`, { headers: headers(author) })).json()).course;
  assert.equal(authorContent.postep, 0);
  await query('INSERT INTO zakonczone_podrozdzialy (id_uzytkownik, id_podrozdzial) VALUES (:uid, :id)', { uid: other.id_uzytkownik, id: testSub.insertId });
  const completedContent = (await (await fetch(`${base}/${id}/content`, { headers: headers(other) })).json()).course;
  assert.equal(completedContent.postep, 100);
  assert.equal((await fetch(`${base}/${unrelatedId}/enroll`, { method: 'POST', headers: headers(other) })).status, 201);
  const emptyContent = (await (await fetch(`${base}/${unrelatedId}/content`, { headers: headers(other) })).json()).course;
  assert.equal(emptyContent.postep, 0);
  const remove = (courseId, user) => fetch(`${base}/${courseId}`, { method: 'DELETE', headers: user ? headers(user) : {} });
  assert.equal((await remove(id)).status, 401);
  assert.equal((await remove('invalid', author)).status, 400);
  assert.equal((await remove(2147483647, author)).status, 404);
  assert.equal((await remove(id, other)).status, 403);
  assert.ok(await queryOne('SELECT id_material FROM materialy WHERE id_material = :id', { id: material.insertId }));
  assert.ok(await queryOne('SELECT id_kurs FROM kursy WHERE id_kurs = :id', { id }));
  const response = await remove(id, author);
  assert.equal(response.status, 200, await response.text());
  assert.equal((await remove(id, author)).status, 404);
  assert.equal((await fetch(`${base}/${id}/content`, { headers: headers(other) })).status, 404);

  for (const [table, column, value] of [
   ['kursy', 'id_kurs', id], ['uzytkownicy_kursy', 'id_kurs', id],
   ['rozdzialy', 'id_rozdzial', chapter.insertId],
   ['podrozdzialy', 'id_podrozdzial', materialSub.insertId], ['podrozdzialy', 'id_podrozdzial', testSub.insertId],
   ['materialy', 'id_material', material.insertId], ['zakonczone_podrozdzialy', 'id_podrozdzial', materialSub.insertId],
   ['testy', 'id_test', quiz.insertId], ['pytania', 'id_pytanie', question.insertId],
   ['odpowiedzi', 'id_odpowiedz', answer.insertId], ['testy_podejscia', 'id_testy_podejscia', attempt.insertId],
   ['podejscie_odpowiedz', 'id_testy_podejscia', attempt.insertId],
  ]) {
   assert.equal(await queryOne(`SELECT 1 FROM ${table} WHERE ${column} = :id`, { id: value }), null, `${table} should be removed`);
  }
  await assert.rejects(access(path.join(process.env.UPLOADS_DIR || '/uploads', thumbnail.filename)), { code: 'ENOENT' });
  assert.ok(await queryOne('SELECT id_kurs FROM kursy WHERE id_kurs = :id', { id: unrelatedId }));
  for (const user of users) assert.ok(await queryOne('SELECT id_uzytkownik FROM uzytkownicy WHERE id_uzytkownik = :id', { id: user.id_uzytkownik }));
  const created = await (await fetch(`${base}/created`, { headers: headers(author) })).json();
  const enrolled = await (await fetch(`${base}/enrolled`, { headers: headers(other) })).json();
  const catalog = await (await fetch(base)).json();
  assert.ok(!created.courses.some(course => course.id_kurs === id));
  assert.ok(!enrolled.ids.includes(id));
  assert.ok(!catalog.courses.some(course => course.id_kurs === id));
 } finally {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  for (const [index, id] of courseIds.entries()) await deleteCourse(id, users[index].id_uzytkownik);
  if (thumbnail) await removeCourseImage(thumbnail.filename).catch(error => { if (error.code !== 'ENOENT') throw error; });
  for (const user of users) await deleteUser(user.id_uzytkownik);
  if (category) await query('DELETE FROM kategorie_kursow WHERE id_kategoria_kursu = :id', { id: category.id_kategoria_kursu });
  await closePool();
 }
});
