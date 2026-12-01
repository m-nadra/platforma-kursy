import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/auth/AuthContext";
import { completeCourseSubchapter, getCourseContent } from "@/catalog/catalog";
import CourseMediaPreview from "@/components/CourseMediaPreview";
import GeminiChat from "@/components/GeminiChat";
import CourseQuiz from "@/components/CourseQuiz";

function ToolbarIcon({ menu = false }) {
	return <svg viewBox="0 0 28 28" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
		{menu ? <><path d="M8 6h18M8 14h18M8 22h18" /><path d="M2 6h.1M2 14h.1M2 22h.1" /></> : <path d="m5 5 18 18M23 5 5 23" />}
	</svg>;
}

function Material({ material }) {
	if (material.rodzaj === "tekst") return <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{material.zawartosc}</p>;
	return <CourseMediaPreview material={material} />;
}

export default function Kurs() {
	const { id } = useParams();
	const { authFetch } = useAuth();
	const [course, setCourse] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [activeId, setActiveId] = useState(null);
	const [sidebar, setSidebar] = useState(true);
	const [chatOpen, setChatOpen] = useState(false);
	const [retry, setRetry] = useState(0);
	const [progressError, setProgressError] = useState(null);
	const [progressRetry, setProgressRetry] = useState(0);
	const selectedChapter = course?.rozdzialy.find(chapter => chapter.podrozdzialy.some(sub => sub.id_podrozdzial === activeId));
	const selected = selectedChapter?.podrozdzialy.find(sub => sub.id_podrozdzial === activeId);

	const applyProgress = useCallback((progress) => {
		if (!progress) return;
		setCourse(current => {
			if (!current || String(current.id_kurs) !== String(id)) return current;
			const completed = new Set([...(current.completedSubchapterIds ?? []), ...progress.completedSubchapterIds]);
			const subs = current.rozdzialy.flatMap(chapter => chapter.podrozdzialy);
			const count = subs.filter(sub => completed.has(sub.id_podrozdzial)).length;
			return { ...current, completedSubchapterIds: [...completed], postep: subs.length ? Math.round(count / subs.length * 100) : 0 };
		});
	}, [id]);

	useEffect(() => {
		setProgressError(null);
		if (loading || !selected || selected.rodzaj !== 'material') return;
		let active = true;
		completeCourseSubchapter(authFetch, id, activeId).then(({ data, error }) => {
			if (!active) return;
			if (error) setProgressError(error);
			else applyProgress(data.progress);
		});
		return () => { active = false; };
	}, [authFetch, id, activeId, selected?.rodzaj, loading, progressRetry, applyProgress]);

	useEffect(() => {
		let active = true;
		setLoading(true);
		setError(null);
		getCourseContent(authFetch, id).then(({ data, error }) => {
			if (!active) return;
			if (error) { setError(error); setCourse(null); }
			else {
				setCourse(data.course);
				setActiveId(data.course.rozdzialy.flatMap(chapter => chapter.podrozdzialy)[0]?.id_podrozdzial ?? null);
			}
			setLoading(false);
		});
		return () => { active = false; };
	}, [authFetch, id, retry]);

	if (loading) return <p role="status" className="p-8 text-gray-600">Ładowanie kursu...</p>;
	if (error) return <main className="p-8">
		<p role="alert" className="text-red-600">{error}</p>
		<button type="button" onClick={() => setRetry(value => value + 1)} className="mt-4 mr-6 cursor-pointer text-blue-600">Spróbuj ponownie</button>
		<Link to="/moje-kursy" className="mt-4 inline-block text-blue-600">Moje kursy</Link>
	</main>;

	return <div className="flex h-dvh min-h-0 min-w-0 overflow-hidden bg-white text-[#222]">
		{sidebar && <aside id="course-contents" tabIndex={0} className="flex h-full min-h-0 w-72 shrink-0 flex-col overflow-y-auto overscroll-contain bg-[#f5f5f5] pb-8 sm:w-[340px]" aria-label="Spis treści kursu">
			<div className="px-6 py-6 text-center">
				<h1 className="break-words text-2xl font-semibold text-gray-900">{course.nazwa}</h1>
				<p className="mt-2 text-sm text-gray-600">Ukończono: {course.postep}%</p>
			</div>
			<nav className="mt-3" aria-label="Rozdziały i podrozdziały">
				{course.rozdzialy.map(chapter => <section key={chapter.id_rozdzial} className="mb-5">
					<div className="flex items-center gap-1 px-6">
						<h2 className="min-w-0 flex-1 break-words px-1 py-1 text-base font-semibold">{chapter.nazwa}</h2>
					</div>
					<ul className="mt-3 space-y-2">
						{chapter.podrozdzialy.map(sub => <li key={sub.id_podrozdzial} className={`flex items-center gap-1 border px-5 pl-10 ${sub.id_podrozdzial === activeId ? "border-gray-400 bg-white" : "border-transparent"}`}>
							<button type="button" onClick={() => setActiveId(sub.id_podrozdzial)} aria-current={sub.id_podrozdzial === activeId ? "page" : undefined} className="min-w-0 flex-1 cursor-pointer break-words px-1 py-1 text-left text-base">
								{sub.nazwa}
								{course.completedSubchapterIds?.includes(sub.id_podrozdzial) && <span className="ml-2 text-green-700" aria-label="Ukończony">✓</span>}
								{sub.rodzaj === 'test' && <span className="ml-2 text-xs font-medium text-blue-700">Test</span>}
							</button>
						</li>)}
					</ul>
				</section>)}
			</nav>
		</aside>}
		<div className="flex w-[72px] shrink-0 flex-col items-center gap-4 pt-8">
			<Link to="/moje-kursy" title="Zamknij kurs" aria-label="Zamknij kurs" className="inline-flex cursor-pointer items-center justify-center rounded p-1 focus-visible:outline-2 focus-visible:outline-blue-600"><ToolbarIcon /></Link>
			<button type="button" title={sidebar ? "Ukryj spis treści" : "Pokaż spis treści"} aria-label={sidebar ? "Ukryj spis treści" : "Pokaż spis treści"} aria-controls="course-contents" aria-expanded={sidebar} onClick={() => setSidebar(value => !value)} className="cursor-pointer rounded p-1 focus-visible:outline-2 focus-visible:outline-blue-600"><ToolbarIcon menu /></button>
		</div>
		<main tabIndex={0} aria-label="Treść kursu" className="course-content-scrollbar h-full min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-3 py-10 sm:px-7 lg:pr-16">
			{progressError && <div role="alert" className="mb-5 rounded-md bg-red-50 p-3 text-sm text-red-700">
				<p>Nie udało się zapisać postępu: {progressError}</p>
				<button type="button" onClick={() => setProgressRetry(value => value + 1)} className="mt-2 cursor-pointer font-medium underline">Spróbuj ponownie</button>
			</div>}
			{!selected ? <p className="rounded-lg border border-gray-200 p-6 text-gray-600">{course.rozdzialy.some(ch => ch.podrozdzialy.length) ? "Wybierz podrozdział ze spisu treści." : "Ten kurs nie ma jeszcze opublikowanej treści."}</p> : <>
				<h2 className="mb-6 break-words text-2xl font-semibold text-gray-900">{selected.nazwa}</h2>
				{selected.rodzaj === 'test' ? <div className="rounded-lg border border-gray-300 p-5"><CourseQuiz key={`${selected.id_podrozdzial}-${selected.test?.id_test}`} subchapter={selected} courseId={id} onCompleted={applyProgress} /></div> : <>
					<div key={selected.id_podrozdzial} className="space-y-5">
						{selected.materialy.map(material => <article key={material.id_material} className="rounded-lg border border-gray-300 p-5"><Material material={material} /></article>)}
					</div>
					{!selected.materialy.length && <p className="rounded-lg border border-gray-200 p-6 text-gray-600">Ten podrozdział nie ma jeszcze materiałów.</p>}
				</>}
			</>}
		</main>
		<div className="flex w-[72px] shrink-0 flex-col items-center pt-8">
			<button type="button" title={chatOpen ? "Ukryj Gemini" : "Otwórz Gemini"} aria-label={chatOpen ? "Ukryj Gemini" : "Otwórz Gemini"} aria-controls="course-chat" aria-expanded={chatOpen} onClick={() => setChatOpen(value => !value)} className="cursor-pointer rounded p-1 focus-visible:outline-2 focus-visible:outline-blue-600">
				<svg viewBox="0 0 28 28" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 15v5a3 3 0 0 1-3 3H10l-6 3V7a3 3 0 0 1 3-3h8" /><path d="m21 2 1.5 4.5L27 8l-4.5 1.5L21 14l-1.5-4.5L15 8l4.5-1.5Z" /><path d="M9 14h5M9 18h8" /></svg>
			</button>
		</div>
		<GeminiChat key={id} courseId={id} subchapterId={activeId} lessonName={selected?.nazwa} open={chatOpen} onClose={() => setChatOpen(false)} />
	</div>;
}
