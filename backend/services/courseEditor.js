import { pool } from "../db/pool.js";
import { parseCourseImage, saveCourseImage, removeCourseImage } from "./courseImage.js";
import { validateStoredMedia } from "./courseMedia.js";
import { validQuiz, saveCourseQuiz, pruneOldQuizVersions, deleteSubchapterQuizzes } from "./courseQuiz.js";

export function validateCourseEditor(body) {
 const title = value => typeof value === "string" && value.trim().length > 0 && [...value.trim()].length <= 45;
 const id = value => value == null || (Number.isSafeInteger(value) && value > 0);
 if (!body || !title(body.nazwa) || !Array.isArray(body.rozdzialy) || body.rozdzialy.length > 100) return false;
 if (body.id_kategoria_kursu !== undefined && (!Number.isSafeInteger(body.id_kategoria_kursu) || body.id_kategoria_kursu <= 0)) return false;
 const ids = { chapters: new Set(), subs: new Set(), materials: new Set() };
 const unique = (value, group) => {
  if (!id(value)) return false;
  if (value == null) return true;
  if (ids[group].has(value)) return false;
  ids[group].add(value); return true;
 };
 return body.rozdzialy.every(chapter => chapter && title(chapter.nazwa) && unique(chapter.id_rozdzial, 'chapters') &&
  Array.isArray(chapter.podrozdzialy) && chapter.podrozdzialy.length <= 100 && chapter.podrozdzialy.every(sub =>
   sub && title(sub.nazwa) && unique(sub.id_podrozdzial, 'subs') && ['material','test'].includes(sub.rodzaj) &&
   (sub.rodzaj !== 'test' || (validQuiz(sub.test) && sub.materialy?.length === 0)) &&
   Array.isArray(sub.materialy) && sub.materialy.length <= 100 && sub.materialy.every(material =>
    material && unique(material.id_material, 'materials') && ['tekst','film','zdjecie'].includes(material.rodzaj) &&
    typeof material.zawartosc === 'string' && [...material.zawartosc].length <= 500 &&
    (material.rodzaj === 'tekst' || /^(https?:\/\/\S+|\/uploads\/courses\/\d+\/[a-f0-9-]{36}\.(png|jpg|webp|mp4|webm|ogv))$/i.test(material.zawartosc))
   )
  )
 );
}

export async function saveCourseEditor(idKurs, idAutor, body) {
 const conn = await pool.getConnection();
 let thumbnail = null;
 try {
  await conn.beginTransaction();
  const [courses] = await conn.execute('SELECT autor FROM kursy WHERE id_kurs = ? FOR UPDATE', [idKurs]);
  if (!courses.length || courses[0].autor !== idAutor) {
   await conn.rollback(); return { status: courses.length ? 403 : 404 };
  }
  if (body.id_kategoria_kursu !== undefined) {
   const [categories] = await conn.execute('SELECT id_kategoria_kursu FROM kategorie_kursow WHERE id_kategoria_kursu = ?', [body.id_kategoria_kursu]);
   if (!categories.length) throw Object.assign(new Error('Wybrana kategoria nie istnieje'), { status: 400 });
  }
  try {
   thumbnail = parseCourseImage(body.image);
  } catch (error) { throw Object.assign(error, { status: 400 }); }
  if (thumbnail) await saveCourseImage(thumbnail);
  const [chapters] = await conn.execute('SELECT id_rozdzial FROM rozdzialy WHERE id_kurs = ?', [idKurs]);
  const [subs] = await conn.execute('SELECT p.id_podrozdzial, p.id_rozdzial, p.rodzaj FROM podrozdzialy p JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?', [idKurs]);
  const [materials] = await conn.execute('SELECT m.id_material, m.id_podrozdzial, m.rodzaj, m.zawartosc FROM materialy m JOIN podrozdzialy p ON p.id_podrozdzial = m.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE r.id_kurs = ?', [idKurs]);
  const kept = { chapters: new Set(), subs: new Set(), materials: new Set() };
  const invalid = () => { throw Object.assign(new Error('Nieprawidłowa struktura kursu'), { status: 400 }); };
  await conn.execute('UPDATE kursy SET nazwa = ? WHERE id_kurs = ?', [body.nazwa.trim(), idKurs]);
  if (body.id_kategoria_kursu !== undefined) await conn.execute('UPDATE kursy SET id_kategoria_kursu = ? WHERE id_kurs = ?', [body.id_kategoria_kursu, idKurs]);
  if (thumbnail) await conn.execute('UPDATE kursy SET obraz_podgladu = ? WHERE id_kurs = ?', [thumbnail.filename, idKurs]);
  for (const [ci, chapter] of body.rozdzialy.entries()) {
   let cid = chapter.id_rozdzial;
   if (cid != null) {
    if (!chapters.some(c => c.id_rozdzial === cid)) invalid();
    await conn.execute('UPDATE rozdzialy SET nazwa = ?, kolejnosc = ? WHERE id_rozdzial = ?', [chapter.nazwa.trim(), ci + 1, cid]);
   } else {
    const [result] = await conn.execute('INSERT INTO rozdzialy (nazwa, kolejnosc, id_kurs) VALUES (?, ?, ?)', [chapter.nazwa.trim(), ci + 1, idKurs]); cid = result.insertId;
   }
   kept.chapters.add(cid);
   for (const [si, sub] of chapter.podrozdzialy.entries()) {
    let sid = sub.id_podrozdzial;
    if (sid != null) {
     if (!subs.some(s => s.id_podrozdzial === sid && s.id_rozdzial === cid && s.rodzaj === sub.rodzaj)) invalid();
     await conn.execute('UPDATE podrozdzialy SET nazwa = ?, kolejnosc = ? WHERE id_podrozdzial = ?', [sub.nazwa.trim(), si + 1, sid]);
    } else {
     const [result] = await conn.execute('INSERT INTO podrozdzialy (nazwa, rodzaj, kolejnosc, id_rozdzial) VALUES (?, ?, ?, ?)', [sub.nazwa.trim(), sub.rodzaj, si + 1, cid]); sid = result.insertId;
    }
    kept.subs.add(sid);
    if (sub.rodzaj === 'test') {
     const [tests] = await conn.execute('SELECT id_test FROM testy WHERE id_podrozdzial = ? ORDER BY id_test DESC LIMIT 1', [sid]);
     await saveCourseQuiz(conn, sid, sub.test, tests[0]?.id_test);
    }
    for (const [mi, material] of sub.materialy.entries()) {
     let mid = material.id_material;
     const previous = mid == null ? null : materials.find(m => m.id_material === mid && m.id_podrozdzial === sid);
     if (mid != null && !previous) invalid();
     if (['film', 'zdjecie'].includes(material.rodzaj)) await validateStoredMedia(material, idKurs);
     const content = material.zawartosc;
     if (mid != null) {
      if (!materials.some(m => m.id_material === mid && m.id_podrozdzial === sid)) invalid();
      await conn.execute('UPDATE materialy SET rodzaj = ?, kolejnosc = ?, zawartosc = ? WHERE id_material = ?', [material.rodzaj, mi + 1, content, mid]);
     } else {
      const [result] = await conn.execute('INSERT INTO materialy (rodzaj, kolejnosc, zawartosc, id_podrozdzial) VALUES (?, ?, ?, ?)', [material.rodzaj, mi + 1, content, sid]); mid = result.insertId;
     }
     kept.materials.add(mid);
    }
   }
  }
  for (const material of materials) if (!kept.materials.has(material.id_material)) await conn.execute('DELETE FROM materialy WHERE id_material = ?', [material.id_material]);
  await pruneOldQuizVersions(conn, idKurs);
  for (const sub of subs) if (!kept.subs.has(sub.id_podrozdzial)) {
   if (sub.rodzaj === 'test') {
    await deleteSubchapterQuizzes(conn, sub.id_podrozdzial);
    await conn.execute('DELETE FROM zakonczone_podrozdzialy WHERE id_podrozdzial = ?', [sub.id_podrozdzial]);
   }
   await conn.execute('DELETE FROM podrozdzialy WHERE id_podrozdzial = ?', [sub.id_podrozdzial]);
  }
  for (const chapter of chapters) if (!kept.chapters.has(chapter.id_rozdzial)) await conn.execute('DELETE FROM rozdzialy WHERE id_rozdzial = ?', [chapter.id_rozdzial]);
  await conn.commit(); return { status: 200 };
 } catch (error) {
  await conn.rollback();
  if (thumbnail) await removeCourseImage(thumbnail.filename).catch(() => {});
  throw error;
 } finally { conn.release(); }
}
