import { pool } from '../db/pool.js';
import { readCourseCompletion, recordSubchapterCompletion } from './courseProgress.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
function questionsOf(quiz) {
 return Array.isArray(quiz?.pytania) ? quiz.pytania : quiz?.pytanie !== undefined ? [{ tresc: quiz.pytanie, odpowiedzi: quiz.odpowiedzi }] : [];
}

export function validQuiz(quiz) {
 const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && [...value.trim()].length <= max;
 const questions = questionsOf(quiz);
 return questions.length > 0 && questions.length <= 50 && questions.every(question => question && text(question.tresc, 50) && Array.isArray(question.odpowiedzi) && question.odpowiedzi.length >= 2 && question.odpowiedzi.length <= 10 && question.odpowiedzi.every(answer => answer && text(answer.tresc, 45) && typeof answer.czy_poprawna === 'boolean') && question.odpowiedzi.some(answer => answer.czy_poprawna));
}

function definition(quiz) {
 return { pytania: questionsOf(quiz).map(question => ({ tresc: question.tresc.trim(), odpowiedzi: question.odpowiedzi.map(answer => ({ tresc: answer.tresc.trim(), czy_poprawna: Boolean(answer.czy_poprawna) })) })) };
}

export async function readCourseQuiz(connection, idTest, idSub, includeSolutions = true) {
 const [questions] = await connection.execute('SELECT q.id_pytanie, q.tresc FROM pytania q JOIN testy t ON t.id_test = q.id_test WHERE t.id_test = ? AND t.id_podrozdzial = ? ORDER BY q.id_pytanie', [idTest, idSub]);
 if (!questions.length) return null;
 const [answers] = await connection.execute('SELECT o.id_odpowiedz, o.id_pytanie, o.tresc, o.czy_poprawna FROM odpowiedzi o JOIN pytania q ON q.id_pytanie = o.id_pytanie WHERE q.id_test = ? ORDER BY o.id_odpowiedz', [idTest]);
 return { id_test: idTest, pytania: questions.map(question => ({ id_pytanie: question.id_pytanie, tresc: question.tresc, odpowiedzi: answers.filter(answer => answer.id_pytanie === question.id_pytanie).map(answer => ({ id_odpowiedz: answer.id_odpowiedz, tresc: answer.tresc, ...(includeSolutions ? { czy_poprawna: Boolean(answer.czy_poprawna) } : {}) })) })) };
}

export async function saveCourseQuiz(connection, idSub, quiz, oldTestId) {
 const next = definition(quiz);
 if (oldTestId) {
  const previous = await readCourseQuiz(connection, oldTestId, idSub);
  if (previous && JSON.stringify(definition(previous)) === JSON.stringify(next)) return oldTestId;
 }
 // Preserve previous attempts by creating a new version when a question changes.
 const [test] = await connection.execute('INSERT INTO testy (id_podrozdzial) VALUES (?)', [idSub]);
 for (const item of next.pytania) {
  const [question] = await connection.execute('INSERT INTO pytania (tresc, id_test) VALUES (?, ?)', [item.tresc, test.insertId]);
  for (const answer of item.odpowiedzi) await connection.execute('INSERT INTO odpowiedzi (tresc, czy_poprawna, id_pytanie) VALUES (?, ?, ?)', [answer.tresc, Number(answer.czy_poprawna), question.insertId]);
 }
 return test.insertId;
}

export async function pruneOldQuizVersions(connection, idCourse) {
 const [unused] = await connection.execute(`SELECT t.id_test FROM testy t JOIN podrozdzialy p ON p.id_podrozdzial = t.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial
  WHERE r.id_kurs = ? AND p.rodzaj = 'test'
  AND EXISTS (SELECT 1 FROM testy newer WHERE newer.id_podrozdzial = t.id_podrozdzial AND newer.id_test > t.id_test)
  AND NOT EXISTS (SELECT 1 FROM testy_podejscia tp WHERE tp.id_test = t.id_test)`, [idCourse]);
 for (const test of unused) {
  await connection.execute('DELETE o FROM odpowiedzi o JOIN pytania q ON q.id_pytanie = o.id_pytanie WHERE q.id_test = ?', [test.id_test]);
  await connection.execute('DELETE FROM pytania WHERE id_test = ?', [test.id_test]);
  await connection.execute('DELETE FROM testy WHERE id_test = ?', [test.id_test]);
 }
}

export async function deleteSubchapterQuizzes(connection, subchapterId) {
 await connection.execute('DELETE po FROM podejscie_odpowiedz po JOIN testy_podejscia tp ON tp.id_testy_podejscia = po.id_testy_podejscia JOIN testy t ON t.id_test = tp.id_test WHERE t.id_podrozdzial = ?', [subchapterId]);
 await connection.execute('DELETE tp FROM testy_podejscia tp JOIN testy t ON t.id_test = tp.id_test WHERE t.id_podrozdzial = ?', [subchapterId]);
 await connection.execute('DELETE o FROM odpowiedzi o JOIN pytania q ON q.id_pytanie = o.id_pytanie JOIN testy t ON t.id_test = q.id_test WHERE t.id_podrozdzial = ?', [subchapterId]);
 await connection.execute('DELETE q FROM pytania q JOIN testy t ON t.id_test = q.id_test WHERE t.id_podrozdzial = ?', [subchapterId]);
 await connection.execute('DELETE FROM testy WHERE id_podrozdzial = ?', [subchapterId]);
}

export async function gradeCourseQuiz(userId, courseId, subchapterId, testId, answers) {
 const connection = await pool.getConnection();
 try {
  await connection.beginTransaction();
  const [courses] = await connection.execute('SELECT id_kurs FROM kursy WHERE id_kurs = ? FOR UPDATE', [courseId]);
  if (!courses.length) throw fail(404, 'Kurs nie istnieje');
  const [enrolled] = await connection.execute('SELECT 1 FROM uzytkownicy_kursy WHERE id_uzytkownik = ? AND id_kurs = ?', [userId, courseId]);
  if (!enrolled.length) throw fail(403, 'Zapisz się na kurs, aby rozwiązać test');
  const [tests] = await connection.execute(`SELECT t.id_test FROM testy t JOIN podrozdzialy p ON p.id_podrozdzial = t.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE p.id_podrozdzial = ? AND p.rodzaj = 'test' AND r.id_kurs = ? ORDER BY t.id_test DESC LIMIT 1`, [subchapterId, courseId]);
  if (!tests.length) throw fail(404, 'Test nie istnieje w tym kursie');
  if (tests[0].id_test !== testId) throw fail(409, 'Test został zmieniony. Odśwież stronę kursu');
  const quiz = await readCourseQuiz(connection, testId, subchapterId);
  if (!quiz || answers.some(id => !quiz.pytania.some(question => question.odpowiedzi.some(answer => answer.id_odpowiedz === id)))) throw fail(400, 'Wybierz odpowiedzi należące do tego testu');
  if (quiz.pytania.some(question => !question.odpowiedzi.some(answer => answers.includes(answer.id_odpowiedz)))) throw fail(400, 'Odpowiedz na każde pytanie testu');
  const results = quiz.pytania.map(question => {
   const selected = question.odpowiedzi.filter(answer => answers.includes(answer.id_odpowiedz));
   const expected = question.odpowiedzi.filter(answer => answer.czy_poprawna);
   return { questionId: question.id_pytanie, correct: selected.length === expected.length && selected.every(answer => answer.czy_poprawna) };
  });
  const correctCount = results.filter(result => result.correct).length;
  const total = results.length;
  const [attempt] = await connection.execute('INSERT INTO testy_podejscia (id_uzytkownik, id_test, ile_poprawnych, data_podejscia) VALUES (?, ?, ?, NOW())', [userId, testId, correctCount]);
  for (const answer of answers) await connection.execute('INSERT INTO podejscie_odpowiedz (id_testy_podejscia, id_odpowiedz) VALUES (?, ?)', [attempt.insertId, answer]);
  const progress = correctCount === total
   ? await recordSubchapterCompletion(connection, userId, courseId, subchapterId)
   : await readCourseCompletion(connection, userId, courseId);
  await connection.commit();
  return { correct: correctCount === total, correctCount, total, percentage: Math.round(correctCount / total * 100), questions: results, progress };
 } catch (error) { await connection.rollback(); throw error; }
 finally { connection.release(); }
}
