import test from 'node:test';
import assert from 'node:assert/strict';
import { validQuiz } from '../services/courseQuiz.js';
import { validateCourseEditor } from '../services/courseEditor.js';

test('quiz validation requires a question, 2–10 nonempty answers and a correct answer', () => {
 const quiz = { pytanie: 'Which answer is correct?', odpowiedzi: [{ tresc: 'A', czy_poprawna: true }, { tresc: 'B', czy_poprawna: false }] };
 assert.equal(validQuiz(quiz), true);
 const question = { tresc: quiz.pytanie, odpowiedzi: quiz.odpowiedzi };
 assert.equal(validQuiz({ pytania: [question, { ...question, tresc: 'Another question' }] }), true);
 assert.equal(validQuiz({ pytania: [] }), false);
 assert.equal(validQuiz({ pytania: Array(51).fill(question) }), false);
 assert.equal(validQuiz({ pytania: [question, { ...question, tresc: '' }] }), false);
 assert.equal(validQuiz({ pytania: [question, { ...question, odpowiedzi: [] }] }), false);
 assert.equal(validQuiz({ pytania: [question, { ...question, odpowiedzi: quiz.odpowiedzi.map(answer => ({ ...answer, czy_poprawna: false })) }] }), false);
 assert.equal(validQuiz({ ...quiz, odpowiedzi: quiz.odpowiedzi.map(answer => ({ ...answer, czy_poprawna: true })) }), true);
 for (const invalid of [null, {}, { ...quiz, pytanie: ' ' }, { ...quiz, pytanie: 'x'.repeat(51) }, { ...quiz, odpowiedzi: quiz.odpowiedzi.slice(0, 1) }, { ...quiz, odpowiedzi: Array.from({ length: 11 }, () => quiz.odpowiedzi[0]) }, { ...quiz, odpowiedzi: [{ tresc: '', czy_poprawna: true }, quiz.odpowiedzi[1]] }, { ...quiz, odpowiedzi: quiz.odpowiedzi.map(answer => ({ ...answer, czy_poprawna: false })) }, { ...quiz, odpowiedzi: [{ tresc: 'x'.repeat(46), czy_poprawna: true }, quiz.odpowiedzi[1]] }, { ...quiz, odpowiedzi: [{ tresc: 'A', czy_poprawna: 'false' }, quiz.odpowiedzi[1]] }]) assert.equal(validQuiz(invalid), false);
 const draft = { nazwa: 'Course', rozdzialy: [{ nazwa: 'Chapter', podrozdzialy: [{ nazwa: 'Quiz', rodzaj: 'test', materialy: [], test: quiz }] }] };
 assert.equal(validateCourseEditor(draft), true);
 draft.rozdzialy[0].podrozdzialy[0].test = { ...quiz, odpowiedzi: [] };
 assert.equal(validateCourseEditor(draft), false);
 draft.rozdzialy[0].podrozdzialy[0] = { nazwa: 'Lesson', rodzaj: 'material', materialy: [{ rodzaj: 'test', zawartosc: '', test: quiz }] };
 assert.equal(validateCourseEditor(draft), false);
 draft.rozdzialy[0].podrozdzialy[0] = { nazwa: 'Quiz', rodzaj: 'test', test: quiz, materialy: [{ rodzaj: 'tekst', zawartosc: 'Invalid mixed content' }] };
 assert.equal(validateCourseEditor(draft), false);
});
