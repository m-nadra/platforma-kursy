import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pool, query, closePool } from '../db/pool.js';
import { createUser, deleteUser } from '../db/users.js';
import { createCategory, createCourse } from '../db/courses.js';
import { deleteCourse } from '../services/courseDeletion.js';
import { convertCourseInlineTests } from '../db/migrateStandaloneTests.js';

test('migration preserves quiz, question, answer and attempt IDs and lesson ordering', async context => {
 let user, category, courseId, connection;
 try {
  const [column] = await query("SELECT COLUMN_TYPE AS type FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'materialy' AND COLUMN_NAME = 'rodzaj'");
  if (!column.type.includes("'test'")) { context.skip('Legacy material type already removed'); return; }
  const suffix = randomUUID().slice(0, 8);
  user = await createUser({ nazwa: `migrate_${suffix}`, email: `${suffix}@example.test`, password: randomUUID() });
  category = await createCategory(`Migration ${suffix}`);
  courseId = await createCourse({ nazwa: 'Migration test', idKategoria: category.id_kategoria_kursu, idAutor: user.id_uzytkownik, obraz: null });
  connection = await pool.getConnection(); await connection.beginTransaction();
  const [chapter] = await connection.execute("INSERT INTO rozdzialy (nazwa, kolejnosc, id_kurs) VALUES ('Chapter', 1, ?)", [courseId]);
  const [lesson] = await connection.execute("INSERT INTO podrozdzialy (nazwa, rodzaj, kolejnosc, id_rozdzial) VALUES ('Lesson', 'material', 1, ?)", [chapter.insertId]);
  const [following] = await connection.execute("INSERT INTO podrozdzialy (nazwa, rodzaj, kolejnosc, id_rozdzial) VALUES ('Following', 'material', 2, ?)", [chapter.insertId]);
  await connection.execute("INSERT INTO materialy (rodzaj, kolejnosc, zawartosc, id_podrozdzial) VALUES ('tekst', 1, 'Original text', ?)", [lesson.insertId]);
  const fixtures = [];
  for (let i = 0; i < 2; i++) {
   const [quiz] = await connection.execute('INSERT INTO testy (id_podrozdzial) VALUES (?)', [lesson.insertId]);
   const [question] = await connection.execute("INSERT INTO pytania (tresc, id_test) VALUES ('Question', ?)", [quiz.insertId]);
   const [answer] = await connection.execute("INSERT INTO odpowiedzi (tresc, czy_poprawna, id_pytanie) VALUES ('Answer', 1, ?)", [question.insertId]);
   const [attempt] = await connection.execute('INSERT INTO testy_podejscia (id_uzytkownik, id_test, ile_poprawnych, data_podejscia) VALUES (?, ?, 1, NOW())', [user.id_uzytkownik, quiz.insertId]);
   await connection.execute('INSERT INTO podejscie_odpowiedz (id_testy_podejscia, id_odpowiedz) VALUES (?, ?)', [attempt.insertId, answer.insertId]);
   await connection.execute("INSERT INTO materialy (rodzaj, kolejnosc, zawartosc, id_podrozdzial) VALUES ('test', ?, ?, ?)", [i + 2, String(quiz.insertId), lesson.insertId]);
   fixtures.push({ quiz: quiz.insertId, question: question.insertId, answer: answer.insertId, attempt: attempt.insertId });
  }
  assert.equal(await convertCourseInlineTests(connection, courseId), 2);
  const [subs] = await connection.execute('SELECT id_podrozdzial, rodzaj, kolejnosc FROM podrozdzialy WHERE id_rozdzial = ? ORDER BY kolejnosc', [chapter.insertId]);
  assert.deepEqual(subs.map(sub => sub.rodzaj), ['material', 'test', 'test', 'material']);
  assert.deepEqual(subs.map(sub => sub.kolejnosc), [1, 2, 3, 4]);
  assert.equal(subs[0].id_podrozdzial, lesson.insertId); assert.equal(subs[3].id_podrozdzial, following.insertId);
  const [materials] = await connection.execute('SELECT rodzaj, zawartosc FROM materialy WHERE id_podrozdzial = ?', [lesson.insertId]);
  assert.deepEqual(materials, [{ rodzaj: 'tekst', zawartosc: 'Original text' }]);
  for (const [i, fixture] of fixtures.entries()) {
   const [rows] = await connection.execute('SELECT t.id_test, t.id_podrozdzial, q.id_pytanie, o.id_odpowiedz, tp.id_testy_podejscia FROM testy t JOIN pytania q ON q.id_test = t.id_test JOIN odpowiedzi o ON o.id_pytanie = q.id_pytanie JOIN testy_podejscia tp ON tp.id_test = t.id_test JOIN podejscie_odpowiedz po ON po.id_testy_podejscia = tp.id_testy_podejscia AND po.id_odpowiedz = o.id_odpowiedz WHERE t.id_test = ?', [fixture.quiz]);
   assert.deepEqual(rows, [{ id_test: fixture.quiz, id_podrozdzial: subs[i + 1].id_podrozdzial, id_pytanie: fixture.question, id_odpowiedz: fixture.answer, id_testy_podejscia: fixture.attempt }]);
  }
  assert.equal(await convertCourseInlineTests(connection, courseId), 0);
 } finally {
  if (connection) { await connection.rollback(); connection.release(); }
  if (courseId) await deleteCourse(courseId, user.id_uzytkownik);
  if (user) await deleteUser(user.id_uzytkownik);
  if (category) await query('DELETE FROM kategorie_kursow WHERE id_kategoria_kursu = :id', { id: category.id_kategoria_kursu });
  await closePool();
 }
});
