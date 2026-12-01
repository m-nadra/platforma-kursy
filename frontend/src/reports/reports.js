async function request(authFetch, { method = "GET", body } = {}) {
	try {
		const response = await authFetch("/api/reports", {
			method,
			headers: body ? { "Content-Type": "application/json" } : undefined,
			body: body ? JSON.stringify(body) : undefined,
		});

		const data = await response.json().catch(() => ({}));

		if (!response.ok) {
			return { error: data.error || "Wystąpił błąd" };
		}

		return { data };
	} catch {
		return { error: "Nie udało się połączyć z serwerem" };
	}
}

export function getMyReports(authFetch) {
	return request(authFetch);
}

export function sendReport(authFetch, temat, tresc) {
	return request(authFetch, { method: "POST", body: { temat, tresc } });
}
