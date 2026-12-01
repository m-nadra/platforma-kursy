export function createQuizQuestion() {
 return { _key: crypto.randomUUID(), tresc: '', odpowiedzi: [{ tresc: '', czy_poprawna: false }, { tresc: '', czy_poprawna: false }] };
}

export function quizReady(quiz) {
 return Boolean(quiz?.pytania?.length && quiz.pytania.length <= 50 && quiz.pytania.every(question => question.tresc.trim() && question.odpowiedzi.length >= 2 && question.odpowiedzi.length <= 10 && question.odpowiedzi.every(answer => answer.tresc.trim()) && question.odpowiedzi.some(answer => answer.czy_poprawna)));
}

export default function QuizEditor({ quiz, onChange }) {
 const field = 'mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-base focus:border-blue-600 focus:outline-none';
 function updateQuestion(index, values) {
  onChange({ ...quiz, pytania: quiz.pytania.map((question, i) => i === index ? { ...question, ...values } : question) });
 }
 function updateAnswer(qi, ai, values) {
  updateQuestion(qi, { odpowiedzi: quiz.pytania[qi].odpowiedzi.map((answer, i) => i === ai ? { ...answer, ...values } : answer) });
 }
 return <div className="space-y-4">
  <h3 className="text-lg font-semibold">Test</h3>
  <p className="text-sm text-gray-600">Dodaj odpowiedzi i zaznacz wszystkie poprawne.</p>
  {quiz.pytania.map((question, qi) => <section key={question.id_pytanie ?? question._key ?? qi} className="space-y-4 rounded-lg border border-gray-300 p-4">
   <div className="flex items-center justify-between gap-3">
    <h4 className="font-semibold">Pytanie {qi + 1}</h4>
    <button type="button" disabled={quiz.pytania.length <= 1} onClick={() => onChange({ ...quiz, pytania: quiz.pytania.filter((_, i) => i !== qi) })} className="cursor-pointer text-sm font-medium text-red-600 disabled:cursor-not-allowed disabled:opacity-40">Usuń pytanie</button>
   </div>
   <label className="block text-sm font-medium">Treść pytania
    <input autoFocus={qi === 0} maxLength={50} value={question.tresc} onChange={event => updateQuestion(qi, { tresc: event.target.value })} className={field} />
   </label>
   <div className="space-y-3">{question.odpowiedzi.map((answer, index) => <div key={answer.id_odpowiedz ?? index} className="rounded-md border border-gray-200 p-3">
   <label className="block text-sm font-medium">Odpowiedź {index + 1}
    <input maxLength={45} value={answer.tresc} onChange={event => updateAnswer(qi, index, { tresc: event.target.value })} className={field} />
   </label>
   <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
    <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={answer.czy_poprawna} onChange={event => updateAnswer(qi, index, { czy_poprawna: event.target.checked })} className="h-4 w-4 cursor-pointer accent-blue-700" />Poprawna odpowiedź</label>
    <button type="button" disabled={question.odpowiedzi.length <= 2} onClick={() => updateQuestion(qi, { odpowiedzi: question.odpowiedzi.filter((_, i) => i !== index) })} className="cursor-pointer text-sm font-medium text-red-600 disabled:cursor-not-allowed disabled:opacity-40">Usuń odpowiedź</button>
   </div>
  </div>)}</div>
   <button type="button" disabled={question.odpowiedzi.length >= 10} onClick={() => updateQuestion(qi, { odpowiedzi: [...question.odpowiedzi, { tresc: '', czy_poprawna: false }] })} className="cursor-pointer rounded-md border border-blue-700 px-4 py-2 text-sm font-medium text-blue-700 disabled:cursor-not-allowed disabled:opacity-40">Dodaj odpowiedź</button>
  </section>)}
  <button type="button" disabled={quiz.pytania.length >= 50} onClick={() => onChange({ ...quiz, pytania: [...quiz.pytania, createQuizQuestion()] })} className="cursor-pointer rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40">Dodaj pytanie</button>
  {!quizReady(quiz) && <p className="text-sm text-gray-600">Uzupełnij wszystkie pytania. Każde musi mieć co najmniej dwie odpowiedzi i przynajmniej jedną poprawną.</p>}
 </div>;
}
