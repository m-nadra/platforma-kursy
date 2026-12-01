export function filterCourses(courses, { search = "", category = "", sort = "najnowsze" }) {
	const term = search.trim().toLocaleLowerCase("pl");
	return courses.filter((course) =>
		course.nazwa.toLocaleLowerCase("pl").includes(term) &&
		(!category || String(course.id_kategoria_kursu) === String(category))
	).sort((a, b) => {
		const newestFirst = new Date(b.data_utworzenia) - new Date(a.data_utworzenia) || b.id_kurs - a.id_kurs;
		if (sort === "nazwa") return a.nazwa.localeCompare(b.nazwa, "pl") || newestFirst;
		if (sort === "najstarsze") return -newestFirst;
		if (sort === "popularne") return Number(b.ile_zapisow) - Number(a.ile_zapisow) || newestFirst;
		return newestFirst;
	});
}
