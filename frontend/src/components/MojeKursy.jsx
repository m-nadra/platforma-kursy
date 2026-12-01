import { useEffect, useState } from "react";
import { Link } from "react-router";
import Navbar from "@/components/Navbar";
import DodajKurs from "@/components/DodajKurs";
import { useAuth } from "@/auth/AuthContext";
import { deleteCourse, getCategories, getCreatedCourses, getEnrolledCourses } from "@/catalog/catalog";
import { filterCourses } from "@/catalog/filterCourses";

const inputClass =
	"w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const SORT_OPTIONS = [
	["najnowsze", "Najnowsze"],
	["najstarsze", "Najstarsze"],
	["popularne", "Najwięcej zapisanych"],
	["nazwa", "Nazwa (A-Z)"],
];

export default function MojeKursy() {
	const { authFetch } = useAuth();
	const [courses, setCourses] = useState([]);
	const [createdCourses, setCreatedCourses] = useState([]);
	const [createdLoading, setCreatedLoading] = useState(true);
	const [createdError, setCreatedError] = useState(null);
	const [deletingId, setDeletingId] = useState(null);
	const [deleteError, setDeleteError] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [retry, setRetry] = useState(0);
	const [showCreate, setShowCreate] = useState(false);
	const [categories, setCategories] = useState([]);
	const [searchInput, setSearchInput] = useState("");
	const [search, setSearch] = useState("");
	const [category, setCategory] = useState("");
	const [sort, setSort] = useState("najnowsze");
	const [showFilters, setShowFilters] = useState(false);
	const visibleCourses = filterCourses(courses, { search, category, sort });
	const visibleCreatedCourses = filterCourses(createdCourses, { search, category, sort });

	useEffect(() => {
		let active = true;
		setCreatedLoading(true);
		setCreatedError(null);
		getCreatedCourses(authFetch).then(({ data, error }) => {
			if (!active) return;
			if (error) setCreatedError(error);
			else setCreatedCourses(data.courses);
			setCreatedLoading(false);
		});
		return () => { active = false; };
	}, [authFetch, retry]);

	useEffect(() => {
		let active = true;
		getCategories(authFetch).then(({ data }) => {
			if (active && data) setCategories(data.categories);
		});
		return () => { active = false; };
	}, [authFetch]);

	useEffect(() => {
		let active = true;
		setLoading(true);
		setError(null);

		getEnrolledCourses(authFetch).then(({ data, error }) => {
			if (!active) return;

			if (error) setError(error);
			else setCourses(data.courses);

			setLoading(false);
		});

		return () => {
			active = false;
		};
	}, [authFetch, retry]);

	async function handleDelete(course) {
		if (deletingId !== null) return;
		if (!window.confirm(`Czy na pewno usunąć kurs „${course.nazwa}”? Kurs, jego treści oraz zapisy uczestników zostaną trwale usunięte.`)) return;
		setDeletingId(course.id_kurs);
		setDeleteError(null);
		const { error } = await deleteCourse(authFetch, course.id_kurs);
		setDeletingId(null);
		if (error) {
			setDeleteError(error);
			return;
		}
		setCreatedCourses((current) => current.filter((item) => item.id_kurs !== course.id_kurs));
		setCourses((current) => current.filter((item) => item.id_kurs !== course.id_kurs));
		setRetry((current) => current + 1);
	}

	return (
		<div className="min-h-screen bg-white">
			<Navbar />

			<main className="mx-auto max-w-5xl px-4 py-8">
				<div className="flex flex-wrap items-center gap-4">
					<button
						type="button"
						onClick={() => setShowFilters((current) => !current)}
						aria-expanded={showFilters}
						aria-controls="my-course-filters"
						className="cursor-pointer rounded-md bg-blue-600 px-4 py-2 font-medium text-white"
					>
						Filtruj
					</button>
					<form onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); }} className="flex flex-1 gap-2">
						<input
							type="text"
							value={searchInput}
							onChange={(event) => setSearchInput(event.target.value)}
							placeholder="Wyszukaj kurs"
							aria-label="Wyszukaj kurs"
							className={inputClass}
						/>
						<button type="submit" className="cursor-pointer rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-700">
							Szukaj
						</button>
					</form>
					<button
						type="button"
						onClick={() => setShowCreate(true)}
						className="cursor-pointer whitespace-nowrap rounded-md bg-blue-600 px-4 py-2 font-medium text-white"
					>
						Dodaj kurs
					</button>
				</div>
				{showFilters && (
					<div id="my-course-filters" className="mt-4 grid gap-4 rounded-xl border border-gray-200 p-4 sm:grid-cols-2">
						<div>
							<label htmlFor="my-course-category" className="mb-1 block text-sm font-medium text-gray-700">Kategoria</label>
							<select id="my-course-category" value={category} onChange={(event) => setCategory(event.target.value)} className={inputClass}>
								<option value="">Wszystkie</option>
								{categories.map((item) => (
									<option key={item.id_kategoria_kursu} value={item.id_kategoria_kursu}>{item.nazwa}</option>
								))}
							</select>
						</div>
						<div>
							<label htmlFor="my-course-sort" className="mb-1 block text-sm font-medium text-gray-700">Sortuj według</label>
							<select id="my-course-sort" value={sort} onChange={(event) => setSort(event.target.value)} className={inputClass}>
								{SORT_OPTIONS.map(([value, label]) => (
									<option key={value} value={value}>{label}</option>
								))}
							</select>
						</div>
					</div>
				)}
				<h1 className="mt-8 text-2xl font-semibold text-gray-900">
					Moje kursy ({courses.length})
				</h1>
				{showCreate && (
					<DodajKurs
						onClose={() => setShowCreate(false)}
						onCreated={() => {
							setShowCreate(false);
							setRetry((current) => current + 1);
						}}
					/>
				)}
				{loading ? (
					<p role="status" className="mt-4 text-gray-600">Ładowanie kursów...</p>
				) : error ? (
					<div role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-600">
						<p>{error}</p>
						<button
							type="button"
							onClick={() => setRetry((current) => current + 1)}
							className="mt-2 cursor-pointer font-medium underline"
						>
							Spróbuj ponownie
						</button>
					</div>
				) : courses.length === 0 ? (
					<div className="mt-4 text-gray-600">
						<p>Nie jesteś jeszcze zapisany na żaden kurs.</p>
						<Link to="/katalog" className="mt-3 inline-block font-medium text-blue-600 hover:underline">
							Przejdź do katalogu kursów
						</Link>
					</div>
				) : visibleCourses.length === 0 ? (
					<p role="status" className="mt-4 text-gray-600">Nie znaleziono kursów.</p>
				) : (
					<div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
						{visibleCourses.map((course) => (
							<article key={course.id_kurs} className="flex flex-col rounded-xl border border-gray-200 p-4">
								{course.obraz_podgladu ? (
									<img
										src={`/uploads/${course.obraz_podgladu}`}
										alt={course.nazwa}
										className="aspect-video w-full rounded-md object-cover"
									/>
								) : (
									<div className="aspect-video w-full rounded-md bg-gray-200" />
								)}
								<p className="mt-3 text-sm text-gray-600">{course.kategoria}</p>
								<h2 className="font-semibold text-gray-900">{course.nazwa}</h2>
								<p className="mt-3 text-sm font-medium text-gray-600">Ukończono: {course.postep}%</p>
								<Link to={`/kursy/${course.id_kurs}`} className="mt-4 cursor-pointer rounded-md bg-blue-600 px-4 py-2 text-center text-sm font-medium text-white">Otwórz</Link>
							</article>
						))}
					</div>
				)}
				<section className="mt-10" aria-labelledby="created-courses-heading">
					<h2 id="created-courses-heading" className="text-2xl font-semibold text-gray-900">
						Stworzone kursy ({createdCourses.length})
					</h2>
					{deleteError && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-600">{deleteError}</p>}
					{deletingId !== null && <p role="status" className="mt-4 text-sm text-gray-600">Usuwanie kursu...</p>}
					{createdLoading ? (
						<p role="status" className="mt-4 text-gray-600">Ładowanie stworzonych kursów...</p>
					) : createdError ? (
						<div role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-600">
							<p>{createdError}</p>
							<button type="button" onClick={() => setRetry((current) => current + 1)} className="mt-2 cursor-pointer font-medium underline">
								Spróbuj ponownie
							</button>
						</div>
					) : createdCourses.length === 0 ? (
						<p className="mt-4 text-gray-600">Nie masz jeszcze stworzonych kursów. Użyj przycisku „Dodaj kurs”, aby stworzyć pierwszy kurs.</p>
					) : visibleCreatedCourses.length === 0 ? (
						<p role="status" className="mt-4 text-gray-600">Nie znaleziono stworzonych kursów.</p>
					) : (
						<div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
							{visibleCreatedCourses.map((course) => (
								<article key={course.id_kurs} className="flex flex-col rounded-xl border border-gray-200 p-4">
									{course.obraz_podgladu ? (
										<img src={`/uploads/${course.obraz_podgladu}`} alt={course.nazwa} className="aspect-video w-full rounded-md object-cover" />
									) : (
										<div className="aspect-video w-full rounded-md bg-gray-200" />
									)}
									<p className="mt-3 text-sm text-gray-600">{course.kategoria}</p>
									<h3 className="font-semibold text-gray-900">{course.nazwa}</h3>
									<p className="mt-3 text-sm text-gray-600">Zapisanych: {course.ile_zapisow}</p>
									<div className="mt-4 flex items-center gap-2">
										<Link to={`/kursy/${course.id_kurs}/edycja`} className="flex-1 cursor-pointer rounded-md bg-blue-600 px-4 py-2 text-center text-sm font-medium text-white">Edytuj kurs</Link>
										<button type="button" onClick={() => handleDelete(course)} disabled={deletingId !== null} aria-label={`Usuń kurs: ${course.nazwa}`} title="Usuń kurs" className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md bg-red-600 p-2 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:opacity-60">
											<svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7M14 10v7" /></svg>
										</button>
									</div>
								</article>
							))}
						</div>
					)}
				</section>
			</main>
		</div>
	);
}
