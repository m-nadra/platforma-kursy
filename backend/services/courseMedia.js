import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, stat, readdir, unlink, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../db/pool.js';

const root = path.resolve(process.env.UPLOADS_DIR || '/uploads', 'courses');
const filenamePattern = /^[a-f0-9-]{36}\.(png|jpg|webp|mp4|webm|ogv)$/i;
const badRequest = message => Object.assign(new Error(message), { status: 400 });

function directory(id) {
 if (!Number.isSafeInteger(id) || id <= 0) throw badRequest('Nieprawidłowy kurs');
 return path.join(root, String(id));
}

function detectMedia(buffer, mime) {
 if (!Buffer.isBuffer(buffer) || !buffer.length) throw badRequest('Wybierz plik z urządzenia');
 if (buffer.length > 10 * 1024 * 1024) {
  throw Object.assign(new Error('Obraz może mieć maksymalnie 10 MB'), { status: 413 });
 }
 const types = {
  'image/png': ['png', buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))],
  'image/jpeg': ['jpg', buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255],
  'image/webp': ['webp', buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'],
 };
 if (!types[mime]?.[1]) throw badRequest('Wybierz obraz PNG, JPEG lub WebP. Film dodaj przez adres URL');
 return { extension: types[mime][0], rodzaj: 'zdjecie' };
}

export async function saveCourseMedia(id, author, buffer, mime) {
 const media = detectMedia(buffer, mime);
 const connection = await pool.getConnection();
 const filename = `${randomUUID()}.${media.extension}`;
 let saved = false;
 try {
  await connection.beginTransaction();
  const [courses] = await connection.execute('SELECT autor FROM kursy WHERE id_kurs = ? FOR UPDATE', [id]);
  if (!courses.length || courses[0].autor !== author) throw Object.assign(new Error(courses.length ? 'Możesz edytować tylko własne kursy' : 'Kurs nie istnieje'), { status: courses.length ? 403 : 404 });
  await mkdir(directory(id), { recursive: true });
  await writeFile(path.join(directory(id), filename), buffer, { flag: 'wx' });
  saved = true;
  await connection.commit();
  return { rodzaj: media.rodzaj, url: `/uploads/courses/${id}/${filename}` };
 } catch (error) {
  await connection.rollback();
  if (saved) await unlink(path.join(directory(id), filename)).catch(() => {});
  throw error;
 } finally { connection.release(); }
}

export async function validateStoredMedia(material, courseId) {
 if (!material.zawartosc.startsWith('/uploads/')) return;
 const prefix = `/uploads/courses/${courseId}/`;
 const filename = material.zawartosc.slice(prefix.length);
 const extensions = material.rodzaj === 'zdjecie' ? /\.(png|jpg|webp)$/i : /\.(mp4|webm|ogv)$/i;
 if (!material.zawartosc.startsWith(prefix) || !filenamePattern.test(filename) || !extensions.test(filename)) throw badRequest('Materiał musi należeć do tego kursu i mieć właściwy format');
 const info = await stat(path.join(directory(courseId), filename)).catch(() => null);
 if (!info?.isFile()) throw badRequest('Plik materiału nie istnieje. Wybierz go ponownie');
}

export async function removeCourseMedia(id) {
 const target = directory(id);
 const files = await readdir(target).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
 for (const file of files) if (filenamePattern.test(file)) await unlink(path.join(target, file));
 await rmdir(target).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
