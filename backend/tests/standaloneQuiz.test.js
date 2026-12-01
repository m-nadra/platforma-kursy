import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import coursesRouter from '../routes/courses.js';
import { generateAccessToken } from '../auth/jwt.js';
import { query, closePool } from '../db/pool.js';
import { createCategory, createCourse } from '../db/courses.js';
import { createUser, deleteUser } from '../db/users.js';
import { createEnrollment } from '../db/enrollments.js';
import { deleteCourse } from '../services/courseDeletion.js';

test('standalone quizzes save, grade, version and delete independently of lesson materials', async () => {
 const users = [], courses = [];
 let category, server;
 try {
  const suffix = randomUUID().slice(0, 8);
  for (const role of ['author', 'student']) users.push(await createUser({ nazwa: `quiz_${role}_${suffix}`, email: `${role}_${suffix}@example.test`, password: randomUUID() }));
  const [author, student] = users;
  category = await createCategory(`Quiz ${suffix}`);
  for (let i = 0; i < 2; i++) courses.push(await createCourse({ nazwa: 'Quiz course', idKategoria: category.id_kategoria_kursu, idAutor: author.id_uzytkownik, obraz: null }));
  const [id, otherId] = courses;
  await createEnrollment(student.id_uzytkownik, id);
  const app = express(); app.use(express.json()); app.use('/api/courses', coursesRouter);
  server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  const base = `http://127.0.0.1:${server.address().port}/api/courses`;
  const headers = user => ({ Authorization: `Bearer ${generateAccessToken({ id: user.id_uzytkownik })}`, 'Content-Type': 'application/json' });
  const save = (courseId, body, user = author) => fetch(`${base}/${courseId}/editor`, { method: 'PUT', headers: headers(user), body: JSON.stringify(body) });
  const read = async (courseId = id, user = author) => (await (await fetch(`${base}/${courseId}/${user === author ? 'editor' : 'content'}`, { headers: headers(user) })).json()).course;
  const definition = { pytania: [
   { tresc: 'Choose even numbers', odpowiedzi: [{ tresc: '2', czy_poprawna: true }, { tresc: '3', czy_poprawna: false }, { tresc: '4', czy_poprawna: true }] },
   { tresc: 'What is 2 + 3?', odpowiedzi: [{ tresc: '5', czy_poprawna: true }, { tresc: '6', czy_poprawna: false }] },
  ] };
  const draft = { nazwa: 'Quiz course', rozdzialy: [{ nazwa: 'Chapter', podrozdzialy: [
   { nazwa: 'Lesson', rodzaj: 'material', materialy: [{ rodzaj: 'tekst', zawartosc: 'Example' }] },
   { nazwa: 'Standalone quiz', rodzaj: 'test', materialy: [], test: definition },
  ] }] };
  const invalid = structuredClone(draft); invalid.rozdzialy[0].podrozdzialy[1].test.pytania[1].odpowiedzi = [];
  assert.equal((await save(id, invalid)).status, 400);
  assert.equal((await save(id, draft, student)).status, 403);
  assert.equal((await save(id, draft)).status, 200);
  let saved = await read();
  const lesson = saved.rozdzialy[0].podrozdzialy[0];
  const sub = saved.rozdzialy[0].podrozdzialy[1];
  const quiz = sub.test;
  assert.equal(sub.rodzaj, 'test'); assert.deepEqual(sub.materialy, []); assert.equal(quiz.pytania.length, 2);
  assert.equal(lesson.materialy[0].zawartosc, 'Example');
  assert.deepEqual(quiz.pytania[0].odpowiedzi.map(answer => answer.czy_poprawna), [true, false, true]);
  const publicQuiz = (await read(id, student)).rozdzialy[0].podrozdzialy[1].test;
  assert.equal(publicQuiz.pytania.length, 2);
  assert.ok(publicQuiz.pytania.every(question => question.odpowiedzi.every(answer => !Object.hasOwn(answer, 'czy_poprawna'))));
  const submit = (answers, user = student, testId = quiz.id_test, subId = sub.id_podrozdzial) => fetch(`${base}/${id}/subchapters/${subId}/answer`, { method: 'POST', headers: user ? headers(user) : { 'Content-Type': 'application/json' }, body: JSON.stringify({ testId, answers }) });
  const correct = quiz.pytania.flatMap(question => question.odpowiedzi.filter(answer => answer.czy_poprawna).map(answer => answer.id_odpowiedz));
  assert.equal((await submit(correct, null)).status, 401);
  assert.equal((await submit(correct, author)).status, 403);
  assert.equal((await submit([])).status, 400);
  assert.equal((await submit([correct[0], correct[0]])).status, 400);
  assert.equal((await submit([2147483647])).status, 400);
  assert.equal((await submit(correct.slice(0, -1))).status, 400);
  assert.equal((await submit(correct, student, quiz.id_test, lesson.id_podrozdzial)).status, 404);
  const partialAnswers = [quiz.pytania[0].odpowiedzi.find(answer => !answer.czy_poprawna).id_odpowiedz, correct.at(-1)];
  const notPassed = await (await submit(partialAnswers)).json();
  assert.equal(notPassed.percentage, 50);
  assert.equal(notPassed.progress.postep, 0);
  assert.ok(!notPassed.progress.completedSubchapterIds.includes(sub.id_podrozdzial));
  const full = await (await submit(correct)).json();
  assert.equal(full.correct, true); assert.equal(full.correctCount, 2); assert.equal(full.total, 2); assert.equal(full.percentage, 100);
  assert.equal(full.progress.postep, 50);
  const partial = await (await submit(partialAnswers)).json();
  assert.equal(partial.correct, false); assert.equal(partial.correctCount, 1); assert.equal(partial.percentage, 50);
  assert.deepEqual(partial.questions.map(question => question.correct), [false, true]);
  assert.equal(partial.progress.postep, 50);
  assert.deepEqual((await query('SELECT ile_poprawnych FROM testy_podejscia WHERE id_test = :id ORDER BY id_testy_podejscia', { id: quiz.id_test })).map(row => row.ile_poprawnych), [1, 2, 1]);
  assert.equal((await save(id, saved)).status, 200);
  assert.equal((await read()).rozdzialy[0].podrozdzialy[1].test.id_test, quiz.id_test);
  const forged = structuredClone(saved); forged.nazwa = 'Must roll back'; forged.rozdzialy[0].podrozdzialy[0].id_podrozdzial = 2147483647;
  assert.equal((await save(id, forged)).status, 400); assert.equal((await read()).nazwa, 'Quiz course');
  saved.rozdzialy[0].podrozdzialy[1].test.pytania.reverse();
  assert.equal((await save(id, saved)).status, 200);
  saved = await read();
  const revised = saved.rozdzialy[0].podrozdzialy[1].test;
  assert.notEqual(revised.id_test, quiz.id_test); assert.equal(revised.pytania[0].tresc, 'What is 2 + 3?');
  assert.equal((await submit(correct)).status, 409);
  assert.equal((await query('SELECT 1 FROM testy_podejscia WHERE id_test = :id', { id: quiz.id_test })).length, 3);
  saved.rozdzialy[0].podrozdzialy[1].test.pytania.splice(0, 1);
  assert.equal((await save(id, saved)).status, 200); saved = await read();
  assert.equal(saved.rozdzialy[0].podrozdzialy[1].test.pytania.length, 1);
  assert.equal((await save(otherId, draft)).status, 200);
  const otherQuiz = (await read(otherId)).rozdzialy[0].podrozdzialy[1];
  assert.equal((await submit([otherQuiz.test.pytania[0].odpowiedzi[0].id_odpowiedz], student, saved.rozdzialy[0].podrozdzialy[1].test.id_test)).status, 400);
  assert.equal((await submit(correct, student, otherQuiz.test.id_test, otherQuiz.id_podrozdzial)).status, 404);
  saved.rozdzialy[0].podrozdzialy.splice(1, 1);
  assert.equal((await save(id, saved)).status, 200);
  assert.equal((await read(id, student)).rozdzialy[0].podrozdzialy.length, 1);
  assert.equal((await read()).rozdzialy[0].podrozdzialy[0].materialy[0].zawartosc, 'Example');
  assert.equal((await submit(correct)).status, 404);
  assert.equal((await query('SELECT 1 FROM testy WHERE id_podrozdzial = :id', { id: sub.id_podrozdzial })).length, 0);
  assert.equal((await query('SELECT 1 FROM testy_podejscia WHERE id_test = :id', { id: quiz.id_test })).length, 0);
 } finally {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  for (const id of courses) await deleteCourse(id, users[0].id_uzytkownik);
  for (const user of users) await deleteUser(user.id_uzytkownik);
  if (category) await query('DELETE FROM kategorie_kursow WHERE id_kategoria_kursu = :id', { id: category.id_kategoria_kursu });
  await closePool();
 }
});
