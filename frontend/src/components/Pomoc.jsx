import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/auth/AuthContext";
import { getMyReports, sendReport } from "@/reports/reports";

const inputClass =
	"w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const TEMAT_MAX = 45;
const TRESC_MAX = 250;

export default function Pomoc() {
	const { authFetch } = useAuth();

	const [temat, setTemat] = useState("");
	const [tresc, setTresc] = useState("");
	const [reports, setReports] = useState([]);
	const [sending, setSending] = useState(false);
	const [error, setError] = useState(null);
	const [success, setSuccess] = useState(null);

	async function loadReports() {
		const { data } = await getMyReports(authFetch);
		if (data) setReports(data.reports);
	}

	useEffect(() => {
		loadReports();
	}, [authFetch]);

	async function handleSubmit(event) {
		event.preventDefault();
		setError(null);
		setSuccess(null);

		if (!temat.trim() || !tresc.trim()) {
			setError("Podaj temat i opis problemu");
			return;
		}

		setSending(true);
		const { data, error } = await sendReport(authFetch, temat, tresc);
		setSending(false);

		if (error) {
			setError(error);
			return;
		}

		setSuccess(data.message);
		setTemat("");
		setTresc("");
		loadReports();
	}

	return (
		<div className="min-h-screen bg-white">
			<Navbar />

			<main className="mx-auto max-w-3xl px-4 py-8">
				<h1 className="text-2xl font-semibold text-gray-900">Pomoc</h1>
				<p className="mt-2 text-gray-600">
					Masz problem z kursem lub stroną? Opisz go, a administrator zajmie się zgłoszeniem.
				</p>

				<form onSubmit={handleSubmit} className="mt-6 rounded-xl border border-gray-200 p-6">
					{error && (
						<p className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</p>
					)}
					{success && (
						<p className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-700">{success}</p>
					)}

					<label htmlFor="temat" className="mb-1 block text-sm font-medium text-gray-700">
						Temat
					</label>
					<input
						id="temat"
						type="text"
						value={temat}
						onChange={(e) => setTemat(e.target.value)}
						maxLength={TEMAT_MAX}
						placeholder="Np. Nie działa film w kursie"
						className={inputClass}
					/>

					<label htmlFor="tresc" className="mb-1 mt-4 block text-sm font-medium text-gray-700">
						Opis problemu
					</label>
					<textarea
						id="tresc"
						value={tresc}
						onChange={(e) => setTresc(e.target.value)}
						maxLength={TRESC_MAX}
						rows={5}
						className={inputClass}
					/>
					<p className="mt-1 text-right text-xs text-gray-500">
						{tresc.length}/{TRESC_MAX}
					</p>

					<button
						type="submit"
						disabled={sending}
						className="mt-2 cursor-pointer rounded-md bg-blue-600 px-4 py-2 font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
					>
						{sending ? "Wysyłanie..." : "Wyślij zgłoszenie"}
					</button>
				</form>

				<h2 className="mt-10 text-lg font-semibold text-gray-900">
					Twoje zgłoszenia ({reports.length})
				</h2>

				{reports.length === 0 ? (
					<p className="mt-2 text-gray-600">Nie wysłano jeszcze żadnych zgłoszeń.</p>
				) : (
					<div className="mt-3 flex flex-col gap-3">
						{reports.map((r) => (
							<div key={r.id_zgloszenie} className="rounded-xl border border-gray-200 p-4">
								<div className="flex items-start justify-between gap-4">
									<h3 className="font-semibold text-gray-900">{r.temat}</h3>
									<span
										className={
											r.czy_archiwalne
												? "shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700"
												: "shrink-0 rounded-full bg-yellow-50 px-2 py-0.5 text-xs font-medium text-yellow-700"
										}
									>
										{r.czy_archiwalne ? "Rozpatrzone" : "Oczekuje"}
									</span>
								</div>
								<p className="mt-1 text-sm text-gray-600">{r.tresc}</p>
								<p className="mt-2 text-xs text-gray-500">
									{new Date(r.data_zgloszenia).toLocaleString("pl-PL")}
								</p>
							</div>
						))}
					</div>
				)}
			</main>
		</div>
	);
}
