import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool, query, closePool } from './pool.js';

export async function convertCourseInlineTests(conn, courseId) {
 let moved = 0;
   await conn.execute('SELECT id_kurs FROM kursy WHERE id_kurs = ? FOR UPDATE', [courseId]);
   const [chapters] = await conn.execute('SELECT id_rozdzial FROM rozdzialy WHERE id_kurs = ? ORDER BY kolejnosc, id_rozdzial', [courseId]);
   for (const chapter of chapters) {
    const [subs] = await conn.execute('SELECT id_podrozdzial, nazwa FROM podrozdzialy WHERE id_rozdzial = ? ORDER BY kolejnosc, id_podrozdzial', [chapter.id_rozdzial]);
    let order = 1;
    for (const sub of subs) {
     await conn.execute('UPDATE podrozdzialy SET kolejnosc = ? WHERE id_podrozdzial = ?', [order++, sub.id_podrozdzial]);
     const [materials] = await conn.execute("SELECT id_material, zawartosc FROM materialy WHERE id_podrozdzial = ? AND rodzaj = 'test' ORDER BY kolejnosc, id_material", [sub.id_podrozdzial]);
     for (const material of materials) {
      const testId = Number(material.zawartosc);
      const [tests] = await conn.execute('SELECT id_test FROM testy WHERE id_test = ? AND id_podrozdzial = ?', [testId, sub.id_podrozdzial]);
      if (!tests.length) throw new Error('Nieprawidłowe powiązanie testu. Migracja została wycofana');
      const name = [...`Test: ${sub.nazwa}`].slice(0, 45).join('');
      const [result] = await conn.execute("INSERT INTO podrozdzialy (nazwa, rodzaj, kolejnosc, id_rozdzial) VALUES (?, 'test', ?, ?)", [name, order++, chapter.id_rozdzial]);
      await conn.execute('UPDATE testy SET id_podrozdzial = ? WHERE id_test = ?', [result.insertId, testId]);
      await conn.execute('DELETE FROM materialy WHERE id_material = ?', [material.id_material]);
      moved++;
     }
    }
   }
 return moved;
}

export async function migrateStandaloneTests() {
 const courses = await query("SELECT DISTINCT r.id_kurs FROM materialy m JOIN podrozdzialy p ON p.id_podrozdzial = m.id_podrozdzial JOIN rozdzialy r ON r.id_rozdzial = p.id_rozdzial WHERE m.rodzaj = 'test'");
 let moved = 0;
 for (const course of courses) {
  const conn = await pool.getConnection();
  try {
   await conn.beginTransaction();
   const count = await convertCourseInlineTests(conn, course.id_kurs);
   await conn.commit(); moved += count;
  } catch (error) { await conn.rollback(); throw error; }
  finally { conn.release(); }
 }
 const [column] = await query("SELECT COLUMN_TYPE AS type FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'materialy' AND COLUMN_NAME = 'rodzaj'");
 if (column?.type.includes("'test'")) await query("ALTER TABLE materialy MODIFY COLUMN rodzaj ENUM('film', 'tekst', 'zdjecie') NOT NULL");
 return { moved };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
 try { console.log(JSON.stringify(await migrateStandaloneTests())); }
 finally { await closePool(); }
}
