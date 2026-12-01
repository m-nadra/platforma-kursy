import { pool } from "../db/pool.js";
import { removeCourseImage } from "./courseImage.js";
import { removeCourseMedia } from "./courseMedia.js";

export async function deleteCourse(idKurs, idAutor) {
 const connection = await pool.getConnection();
 let thumbnail = null;
 try {
  await connection.beginTransaction();
  const [courses] = await connection.execute('SELECT autor, obraz_podgladu FROM kursy WHERE id_kurs = ? FOR UPDATE', [idKurs]);
  if (!courses.length || courses[0].autor !== idAutor) {
   await connection.rollback();
   return { status: courses.length ? 403 : 404 };
  }
  // Remove dependent rows from leaves to root, preserving other courses and accounts.
  const statements = [
   `DELETE po FROM podejscie_odpowiedz po JOIN testy_podejscia tp ON tp.id_testy_podejscia = po.id_testy_podejscia JOIN testy t ON t.id_test = tp.id_test JOIN podrozdzialy p ON p.id_podrozdzial = t.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   `DELETE tp FROM testy_podejscia tp JOIN testy t ON t.id_test = tp.id_test JOIN podrozdzialy p ON p.id_podrozdzial = t.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   `DELETE o FROM odpowiedzi o JOIN pytania q ON q.id_pytanie = o.id_pytanie JOIN testy t ON t.id_test = q.id_test JOIN podrozdzialy p ON p.id_podrozdzial = t.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   `DELETE q FROM pytania q JOIN testy t ON t.id_test = q.id_test JOIN podrozdzialy p ON p.id_podrozdzial = t.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   `DELETE t FROM testy t JOIN podrozdzialy p ON p.id_podrozdzial = t.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   `DELETE m FROM materialy m JOIN podrozdzialy p ON p.id_podrozdzial = m.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   `DELETE z FROM zakonczone_podrozdzialy z JOIN podrozdzialy p ON p.id_podrozdzial = z.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   `DELETE p FROM podrozdzialy p JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?`,
   'DELETE FROM rozdzialy WHERE id_kurs = ?',
   'DELETE FROM uzytkownicy_kursy WHERE id_kurs = ?',
   'DELETE FROM kursy WHERE id_kurs = ?',
  ];
  for (const statement of statements) await connection.execute(statement, [idKurs]);
  const filename = courses[0].obraz_podgladu;
  if (filename && /^[a-f0-9-]{36}\.(png|jpg|webp)$/i.test(filename)) {
   const [references] = await connection.execute('SELECT id_kurs FROM kursy WHERE obraz_podgladu = ? LIMIT 1', [filename]);
   if (!references.length) thumbnail = filename;
  }
  await connection.commit();
 } catch (error) {
  await connection.rollback();
  throw error;
 } finally { connection.release(); }
 if (thumbnail) await removeCourseImage(thumbnail).catch(error => {
  if (error.code !== 'ENOENT') console.warn('Nie udało się usunąć miniatury usuniętego kursu:', error.code);
 });
 await removeCourseMedia(idKurs).catch(error => console.warn('Nie udało się usunąć plików kursu:', error.code));
 return { status: 200 };
}
