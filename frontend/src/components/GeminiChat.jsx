import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { sendCourseMessage } from '@/catalog/catalog';

export default function GeminiChat({ courseId, subchapterId, lessonName, open, onClose }) {
 const { authFetch } = useAuth();
 const [messages, setMessages] = useState([]);
 const [input, setInput] = useState('');
 const [sending, setSending] = useState(false);
 const [error, setError] = useState(null);
 const log = useRef(null);
 const textarea = useRef(null);
 const pending = useRef(null);

 useEffect(() => () => pending.current?.abort(), []);
 useEffect(() => {
  if (open) textarea.current?.focus({ preventScroll: true });
 }, [open]);
 useEffect(() => {
  if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
 }, [messages, sending, open]);

 async function send(event) {
  event.preventDefault();
  const text = input.trim();
  if (!text || sending || text.length > 4000) return;
  const history = messages.slice(-20);
  const next = [...history, { role: 'user', text }];
  const controller = new AbortController();
  pending.current = controller;
  setMessages(next); setInput(''); setError(null); setSending(true);
  try {
   const result = await sendCourseMessage(authFetch, courseId, next, subchapterId, controller.signal);
   if (controller.signal.aborted) return;
   if (result.error) { setError(result.error); setMessages(history); setInput(text); }
   else setMessages([...next, { role: 'model', text: result.data.text }]);
  } finally {
   if (!controller.signal.aborted) { setSending(false); pending.current = null; }
  }
 }

 return <aside id="course-chat" aria-label="Czat z Gemini" className={`${open ? 'flex' : 'hidden'} h-full min-h-0 w-72 shrink-0 flex-col bg-[#f5f5f5] sm:w-[340px]`}>
  <div className="shrink-0 px-5 py-6">
   <div className="flex items-center gap-2">
    <h2 className="flex-1 text-center text-2xl font-semibold text-gray-900">Gemini</h2>
    <button type="button" aria-label="Zamknij panel Gemini" onClick={onClose} className="cursor-pointer rounded p-1 focus-visible:outline-2 focus-visible:outline-blue-600">
     <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
   </div>
   {lessonName && <p className="mt-2 break-words text-center text-sm text-gray-600">{lessonName}</p>}
  </div>
  <div ref={log} role="log" aria-label="Rozmowa z Gemini" aria-live="polite" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4">
   {messages.length === 0 && <p className="rounded-lg bg-white p-4 text-sm leading-relaxed text-gray-600">Zadaj pytanie o kurs. Gemini otrzyma tekst otwartego podrozdziału, aby pomóc Ci go zrozumieć.</p>}
   {messages.map((message, index) => <div key={index} className={`rounded-lg p-3 ${message.role === 'user' ? 'ml-5 bg-blue-700 text-white' : 'mr-2 border border-gray-200 bg-white text-gray-900'}`}>
    <p className="mb-1 text-xs font-semibold">{message.role === 'user' ? 'Ty' : 'Gemini'}</p>
    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.text}</p>
   </div>)}
   {sending && <p role="status" className="text-sm text-gray-600">Gemini pisze...</p>}
  </div>
  <form onSubmit={send} className="shrink-0 space-y-3 border-t border-gray-200 p-4">
   {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
   <label className="block text-sm font-medium text-gray-700">Wiadomość
    <textarea ref={textarea} value={input} disabled={sending} onChange={event => setInput(event.target.value)} maxLength={4000} rows={3} placeholder="Napisz do Gemini..." onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form.requestSubmit(); } }} className="mt-1 w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 focus:border-blue-600 focus:outline-none disabled:opacity-60" />
   </label>
   <button type="submit" disabled={sending || !input.trim()} className="w-full cursor-pointer rounded-md bg-blue-700 px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-60">{sending ? 'Wysyłanie...' : 'Wyślij'}</button>
  </form>
 </aside>;
}
