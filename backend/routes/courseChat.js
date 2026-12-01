import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { getCourseById } from '../db/courses.js';
import { getEnrollment } from '../db/enrollments.js';
import { getCourseStructure } from '../db/chapters.js';
import { generateCourseAnswer, validateChatMessages } from '../services/gemini.js';

export function createCourseChatRouter({ answer = generateCourseAnswer } = {}) {
 const router = Router();
 const pending = new Set();
 router.post('/:id/chat', requireAuth, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { messages, subchapterId } = req.body ?? {};
  if (!Number.isSafeInteger(id) || id <= 0 || !validateChatMessages(messages) || (subchapterId != null && (!Number.isSafeInteger(subchapterId) || subchapterId <= 0))) return res.status(400).json({ error: 'Nieprawidłowa wiadomość. Pytanie może mieć do 4000 znaków' });
  const course = await getCourseById(id);
  if (!course) return res.status(404).json({ error: 'Kurs nie istnieje' });
  const uid = req.user.id_uzytkownik;
  if (!await getEnrollment(uid, id)) return res.status(403).json({ error: 'Zapisz się na kurs, aby korzystać z czatu' });
  if (pending.has(uid)) return res.status(429).json({ error: 'Poczekaj na odpowiedź na poprzednie pytanie' });
  pending.add(uid);
  try {
   const chapters = await getCourseStructure(id);
   const lesson = chapters.flatMap(chapter => chapter.podrozdzialy).find(sub => sub.id_podrozdzial === subchapterId);
   if (subchapterId != null && !lesson) return res.status(400).json({ error: 'Podrozdział nie należy do tego kursu' });
   const text = await answer({ messages: messages.map(({ role, text }) => ({ role, text })), courseName: course.nazwa, lessonName: lesson?.nazwa ?? '', lessonText: lesson?.materialy.filter(material => material.rodzaj === 'tekst').map(material => material.zawartosc).join('\n').slice(0, 12000) ?? '' });
   res.json({ text });
  } catch (error) {
   if (error.status) return res.status(error.status).json({ error: error.message });
   throw error;
  } finally { pending.delete(uid); }
 }));
 return router;
}

export default createCourseChatRouter();
