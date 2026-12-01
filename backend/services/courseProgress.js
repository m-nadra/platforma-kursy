import { pool } from '../db/pool.js';

const fail = (status, message) => Object.assign(new Error(message), { status });

export async function readCourseCompletion(connection, userId, courseId) {
 const [rows] = await connection.execute(`SELECT p.id_podrozdzial,
  EXISTS (SELECT 1 FROM zakonczone_podrozdzialy z WHERE z.id_podrozdzial = p.id_podrozdzial AND z.id_uzytkownik = ?) AS completed
  FROM podrozdzialy p JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ? ORDER BY r.kolejnosc, p.kolejnosc, p.id_podrozdzial`, [userId, courseId]);
 const completedSubchapterIds = rows.filter(row => row.completed).map(row => row.id_podrozdzial);
 return { completedSubchapterIds, completedCount: completedSubchapterIds.length, total: rows.length, postep: rows.length ? Math.round(completedSubchapterIds.length / rows.length * 100) : 0 };
}

export function getCourseCompletion(userId, courseId) {
 return readCourseCompletion(pool, userId, courseId);
}

export async function recordSubchapterCompletion(connection, userId, courseId, subchapterId) {
 await connection.execute(`INSERT INTO zakonczone_podrozdzialy (id_uzytkownik, id_podrozdzial) VALUES (?, ?)
  ON DUPLICATE KEY UPDATE id_podrozdzial = id_podrozdzial`, [userId, subchapterId]);
 const progress = await readCourseCompletion(connection, userId, courseId);
 const finished = progress.total > 0 && progress.completedCount === progress.total;
 await connection.execute(`UPDATE uzytkownicy_kursy SET data_modyfikacji = NOW(),
  data_ukonczenia = CASE WHEN ? THEN COALESCE(data_ukonczenia, NOW()) ELSE NULL END
  WHERE id_uzytkownik = ? AND id_kurs = ?`, [finished, userId, courseId]);
 return progress;
}

export async function completeViewedSubchapter(userId, courseId, subchapterId) {
 const connection = await pool.getConnection();
 try {
  await connection.beginTransaction();
  const [courses] = await connection.execute('SELECT id_kurs FROM kursy WHERE id_kurs = ? FOR UPDATE', [courseId]);
  if (!courses.length) throw fail(404, 'Kurs nie istnieje');
  const [enrolled] = await connection.execute('SELECT 1 FROM uzytkownicy_kursy WHERE id_uzytkownik = ? AND id_kurs = ?', [userId, courseId]);
  if (!enrolled.length) throw fail(403, 'Zapisz się na kurs, aby zapisywać postęp');
  const [subs] = await connection.execute('SELECT p.rodzaj FROM podrozdzialy p JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE p.id_podrozdzial = ? AND r.id_kurs = ?', [subchapterId, courseId]);
  if (!subs.length) throw fail(404, 'Podrozdział nie istnieje w tym kursie');
  if (subs[0].rodzaj === 'test') throw fail(409, 'Test zostanie ukończony po uzyskaniu 100% poprawnych odpowiedzi');
  const progress = await recordSubchapterCompletion(connection, userId, courseId, subchapterId);
  await connection.commit();
  return progress;
 } catch (error) { await connection.rollback(); throw error; }
 finally { connection.release(); }
}
