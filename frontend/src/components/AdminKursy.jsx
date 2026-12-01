import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthContext";
import { deleteCourse, getCourses } from "@/admin/admin";

export default function AdminKursy() {
	const { authFetch } = useAuth();

	const [courses, setCourses] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [success, setSuccess] = useState(null);

	async function loadCourses() {
		const { data, error } = await getCourses(authFetch);

		if (error) setError(error);
		else setCourses(data.courses);

		setLoading(false);
	}

	useEffect(() => {
		loadCourses();
	}, [authFetch]);

	async function handleDelete(course) {
		if (!window.confirm(`Czy na pewno usunąć kurs „${course.nazwa}” wraz z całą zawartością?`)) return;

		setError(null);
		setSuccess(null);

		const { data, error } = await deleteCourse(authFetch, course.id_kurs);

		if (error) {
			setError(error);
			return;
		}

		setSuccess(data.message);
		setCourses((current) => current.filter((c) => c.id_kurs !== course.id_kurs));
	}

	return (
		<section>
			<h2 className="text-lg font-semibold text-gray-900">Przegląd kursów</h2>
			<p className="text-gray-500">Wszystkie kursy ({courses.length})</p>

			{error && (
				<p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</p>
			)}
			{success && (
				<p className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-700">{success}</p>
			)}

			{loading ? (
				<p className="mt-4 text-gray-600">Ładowanie kursów...</p>
			) : courses.length === 0 ? (
				<p className="mt-4 text-gray-600">Brak kursów.</p>
			) : (
				<div className="mt-4 overflow-x-auto rounded-xl border border-gray-200">
					<table className="w-full text-left text-sm">
						<thead className="bg-gray-50 text-gray-700">
							<tr>
								<th className="px-4 py-3 font-semibold">Nazwa</th>
								<th className="px-4 py-3 font-semibold">Kategoria</th>
								<th className="px-4 py-3 font-semibold">Autor</th>
								<th className="px-4 py-3 font-semibold">Zapisanych</th>
								<th className="px-4 py-3 font-semibold">Utworzono</th>
								<th className="px-4 py-3" />
							</tr>
						</thead>
						<tbody className="divide-y divide-gray-200">
							{courses.map((c) => (
								<tr key={c.id_kurs}>
									<td className="px-4 py-3 font-medium text-gray-900">{c.nazwa}</td>
									<td className="px-4 py-3 text-gray-600">{c.kategoria}</td>
									<td className="px-4 py-3 text-gray-600">{c.autor}</td>
									<td className="px-4 py-3 text-gray-600">{c.ile_zapisow}</td>
									<td className="px-4 py-3 text-gray-600">
										{new Date(c.data_utworzenia).toLocaleDateString("pl-PL")}
									</td>
									<td className="whitespace-nowrap px-4 py-3 text-right">
										<Link
											to={`/admin/kursy/${c.id_kurs}/edycja`}
											className="mr-4 font-medium text-blue-600 hover:underline"
										>
											Edytuj
										</Link>
										<button
											type="button"
											onClick={() => handleDelete(c)}
											className="cursor-pointer font-medium text-red-600 hover:underline"
										>
											Usuń
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
