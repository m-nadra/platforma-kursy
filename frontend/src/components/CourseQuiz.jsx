import { useState } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { answerCourseQuiz } from '@/catalog/catalog';

export default function CourseQuiz({ subchapter, courseId, onCompleted }) {
 const { authFetch } = useAuth();
 const [answers, setAnswers] = useState([]);
 const [sending, setSending] = useState(false);
 const [result, setResult] = useState(null);
 const [error, setError] = useState(null);
 const quiz = subchapter.test;
 if (!quiz) return <p className="text-gray-600">Test jest chwilowo niedostępny.</p>;
 const complete = quiz.pytania.every(question => question.odpowiedzi.some(answer => answers.includes(answer.id_odpowiedz)));

 async function submit(event) {
  event.preventDefault();
  if (sending || !complete) return;
  setSending(true); setError(null); setResult(null);
  const response = await answerCourseQuiz(authFetch, courseId, subchapter.id_podrozdzial, quiz.id_test, answers);
  if (response.error) setError(response.error);
  else { setResult(response.data); onCompleted?.(response.data.progress); }
  setSending(false);
 }

 return <form onSubmit={submit}>
  <p className="text-sm font-medium text-blue-700">Test</p>
  <p className="mt-2 text-sm text-gray-600">Odpowiedz na wszystkie pytania. W każdym zaznacz wszystkie poprawne odpowiedzi.</p>
  <p className="mt-2 text-sm text-gray-600">Do ukończenia testu wymagane jest 100% poprawnych odpowiedzi.</p>
  {quiz.pytania.map((question, qi) => <fieldset key={question.id_pytanie} disabled={sending} className="mt-5 space-y-3">
   <legend className="mb-3 break-words text-lg font-semibold">{qi + 1}. {question.tresc}</legend>
   {question.odpowiedzi.map(answer => <label key={answer.id_odpowiedz} className="flex cursor-pointer items-start gap-3 rounded-md border border-gray-300 p-3">
    <input type="checkbox" checked={answers.includes(answer.id_odpowiedz)} onChange={event => { setAnswers(current => event.target.checked ? [...current, answer.id_odpowiedz] : current.filter(id => id !== answer.id_odpowiedz)); setResult(null); }} className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-blue-700" />
    <span className="min-w-0 break-words">{answer.tresc}</span>
   </label>)}
   {result && <p className={`text-sm ${result.questions.find(item => item.questionId === question.id_pytanie)?.correct ? 'text-green-700' : 'text-red-700'}`}>{result.questions.find(item => item.questionId === question.id_pytanie)?.correct ? 'Poprawna odpowiedź' : 'Niepoprawna odpowiedź'}</p>}
  </fieldset>)}
  <button type="submit" disabled={sending || !complete} className="mt-4 cursor-pointer rounded-md bg-blue-700 px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-60">{sending ? 'Sprawdzanie...' : 'Sprawdź test'}</button>
  {result && <p role="status" className={`mt-4 rounded-md p-3 text-sm ${result.correct ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>Wynik: {result.correctCount}/{result.total} ({result.percentage}%). {result.correct ? 'Wszystkie odpowiedzi poprawne!' : 'Możesz spróbować ponownie.'}</p>}
  {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
 </form>;
}
