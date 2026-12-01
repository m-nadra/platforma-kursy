import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import coursesRouter from '../routes/courses.js';
import { generateAccessToken } from '../auth/jwt.js';
import { query, closePool } from '../db/pool.js';
import { createCategory, createCourse } from '../db/courses.js';
import { createUser, deleteUser } from '../db/users.js';
import { createEnrollment, getEnrollment } from '../db/enrollments.js';
import { deleteCourse } from '../services/courseDeletion.js';

test('lesson views and submitted quizzes persist per-user progress without duplicate completion', async () => {
 const users = [], courses = [];
 let category, server;
 try {
  const suffix = randomUUID().slice(0, 8);
  for (const role of ['author', 'student']) users.push(await createUser({ nazwa: `progress_${role}_${suffix}`, email: `${role}_${suffix}@example.test`, password: randomUUID() }));
  const [author, student] = users;
  category = await createCategory(`Progress ${suffix}`);
  for (let i = 0; i < 2; i++) courses.push(await createCourse({ nazwa: 'Progress course', idKategoria: category.id_kategoria_kursu, idAutor: author.id_uzytkownik, obraz: null }));
  const [id, otherId] = courses;
  await createEnrollment(student.id_uzytkownik, id);
  await createEnrollment(author.id_uzytkownik, otherId);
  const app = express(); app.use(express.json()); app.use('/api/courses', coursesRouter);
  server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  const base = `http://127.0.0.1:${server.address().port}/api/courses`;
  const headers = user => ({ Authorization: `Bearer ${generateAccessToken({ id: user.id_uzytkownik })}`, 'Content-Type': 'application/json' });
  const save = body => fetch(`${base}/${id}/editor`, { method: 'PUT', headers: headers(author), body: JSON.stringify(body) });
  const content = async (user = student) => (await (await fetch(`${base}/${id}/content`, { headers: headers(user) })).json()).course;
  const enrolledProgress = async (user = student, courseId = id) => {
   const data = await (await fetch(`${base}/enrolled`, { headers: headers(user) })).json();
   return data.courses.find(course => course.id_kurs === courseId)?.postep;
  };
  assert.equal(await enrolledProgress(author, otherId), 0);
  const complete = (sid, user = student, courseId = id) => fetch(`${base}/${courseId}/subchapters/${sid}/complete`, { method: 'POST', headers: user ? headers(user) : {} });
  const draft = { nazwa: 'Progress course', rozdzialy: [{ nazwa: 'Chapter', podrozdzialy: [
   { nazwa: 'First lesson', rodzaj: 'material', materialy: [{ rodzaj: 'tekst', zawartosc: 'Text' }] },
   { nazwa: 'Second lesson', rodzaj: 'material', materialy: [] },
   { nazwa: 'Quiz', rodzaj: 'test', materialy: [], test: { pytania: [{ tresc: 'What is 1 + 1?', odpowiedzi: [{ tresc: '2', czy_poprawna: true }, { tresc: '3', czy_poprawna: false }] }] } },
  ] }] };
  assert.equal((await save(draft)).status, 200);
  let saved = (await (await fetch(`${base}/${id}/editor`, { headers: headers(author) })).json()).course;
  const [first, second, quiz] = saved.rozdzialy[0].podrozdzialy;
  assert.equal((await content()).postep, 0);
  assert.equal(await enrolledProgress(), 0);
  assert.deepEqual((await content()).completedSubchapterIds, []);
  assert.equal((await complete(first.id_podrozdzial, null)).status, 401);
  assert.equal((await complete(first.id_podrozdzial, author)).status, 403);
  assert.equal((await complete('invalid')).status, 400);
  assert.equal((await complete(first.id_podrozdzial, student, 2147483647)).status, 404);
  const chapter = await query("INSERT INTO rozdzialy (nazwa, kolejnosc, id_kurs) VALUES ('Other', 1, :id)", { id: otherId });
  const foreign = await query("INSERT INTO podrozdzialy (nazwa, rodzaj, kolejnosc, id_rozdzial) VALUES ('Foreign', 'material', 1, :id)", { id: chapter.insertId });
  assert.equal((await complete(foreign.insertId)).status, 404);
  const firstResponses = await Promise.all([complete(first.id_podrozdzial), complete(first.id_podrozdzial)]);
  for (const response of firstResponses) {
   assert.equal(response.status, 200);
   const { progress } = await response.json();
   assert.equal(progress.postep, 33); assert.equal(progress.completedCount, 1); assert.equal(progress.total, 3);
   assert.deepEqual(progress.completedSubchapterIds, [first.id_podrozdzial]);
  }
  assert.equal((await query('SELECT 1 FROM zakonczone_podrozdzialy WHERE id_uzytkownik = :uid AND id_podrozdzial = :sid', { uid: student.id_uzytkownik, sid: first.id_podrozdzial })).length, 1);
  assert.equal((await complete(quiz.id_podrozdzial)).status, 409);
  assert.equal((await content()).postep, 33);
  assert.equal(await enrolledProgress(), 33);
  const answer = ids => fetch(`${base}/${id}/subchapters/${quiz.id_podrozdzial}/answer`, { method: 'POST', headers: headers(student), body: JSON.stringify({ testId: quiz.test.id_test, answers: ids }) });
  assert.equal((await answer([])).status, 400);
  assert.equal((await content()).postep, 33);
  const wrong = quiz.test.pytania[0].odpowiedzi.find(item => !item.czy_poprawna).id_odpowiedz;
  const correct = quiz.test.pytania[0].odpowiedzi.find(item => item.czy_poprawna).id_odpowiedz;
  const graded = await (await answer([wrong])).json();
  assert.equal(graded.correct, false); assert.equal(graded.progress.postep, 33);
  assert.ok(!graded.progress.completedSubchapterIds.includes(quiz.id_podrozdzial));
  assert.equal((await content()).postep, 33);
  assert.equal((await (await answer([correct])).json()).progress.postep, 67);
  assert.equal(await enrolledProgress(), 67);
  const refreshed = await content();
  assert.equal(refreshed.postep, 67);
  assert.deepEqual(new Set(refreshed.completedSubchapterIds), new Set([first.id_podrozdzial, quiz.id_podrozdzial]));
  assert.equal((await getEnrollment(student.id_uzytkownik, id)).data_ukonczenia, null);
  const finished = await (await complete(second.id_podrozdzial)).json();
  assert.equal(finished.progress.postep, 100); assert.equal(finished.progress.completedCount, 3);
  assert.equal(await enrolledProgress(), 100);
  assert.ok((await getEnrollment(student.id_uzytkownik, id)).data_ukonczenia);
  await query("UPDATE uzytkownicy_kursy SET data_ukonczenia = '2026-01-01 00:00:00' WHERE id_uzytkownik = :uid AND id_kurs = :id", { uid: student.id_uzytkownik, id });
  const originalDate = (await getEnrollment(student.id_uzytkownik, id)).data_ukonczenia;
  assert.equal((await (await complete(first.id_podrozdzial)).json()).progress.postep, 100);
  assert.equal((await (await answer([wrong])).json()).progress.postep, 100);
  assert.deepEqual((await getEnrollment(student.id_uzytkownik, id)).data_ukonczenia, originalDate);
  await createEnrollment(author.id_uzytkownik, id);
  assert.equal((await content(author)).postep, 0);
  assert.equal(await enrolledProgress(author), 0);
  saved.rozdzialy[0].podrozdzialy.push({ nazwa: 'New lesson', rodzaj: 'material', materialy: [] });
  assert.equal((await save(saved)).status, 200);
  assert.equal((await content()).postep, 75);
  assert.equal(await enrolledProgress(), 75);
  assert.equal((await (await complete(first.id_podrozdzial)).json()).progress.postep, 75);
  assert.equal((await getEnrollment(student.id_uzytkownik, id)).data_ukonczenia, null);
  const added = (await content()).rozdzialy[0].podrozdzialy.at(-1);
  assert.equal((await (await complete(added.id_podrozdzial)).json()).progress.postep, 100);
  assert.ok((await getEnrollment(student.id_uzytkownik, id)).data_ukonczenia);
  assert.equal((await content(author)).postep, 0);
 } finally {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  for (const id of courses) await deleteCourse(id, users[0].id_uzytkownik);
  for (const user of users) await deleteUser(user.id_uzytkownik);
  if (category) await query('DELETE FROM kategorie_kursow WHERE id_kategoria_kursu = :id', { id: category.id_kategoria_kursu });
  await closePool();
 }
});
