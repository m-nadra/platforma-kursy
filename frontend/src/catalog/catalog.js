async function request(authFetch, url, { method = "GET", body, signal } = {}) {
	try {
		const response = await authFetch(url, {
			method,
			signal,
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

export function getCourses(authFetch, { search, category, sort }) {
	const params = new URLSearchParams({ search, category, sort });
	return request(authFetch, `/api/courses?${params}`);
}

export function getEnrolledIds(authFetch) {
	return getEnrolledCourses(authFetch);
}

export function getEnrolledCourses(authFetch) {
	return request(authFetch, "/api/courses/enrolled");
}

export function getCreatedCourses(authFetch) {
	return request(authFetch, "/api/courses/created");
}

export function deleteCourse(authFetch, id) {
	return request(authFetch, `/api/courses/${id}`, { method: "DELETE" });
}

export function getCourseEditor(authFetch, id) {
	return request(authFetch, `/api/courses/${id}/editor`);
}

export function getCourseContent(authFetch, id) {
	return request(authFetch, `/api/courses/${id}/content`);
}

export function completeCourseSubchapter(authFetch, courseId, subchapterId) {
	return request(authFetch, `/api/courses/${courseId}/subchapters/${subchapterId}/complete`, { method: 'POST' });
}

export function answerCourseQuiz(authFetch, courseId, subchapterId, testId, answers) {
	return request(authFetch, `/api/courses/${courseId}/subchapters/${subchapterId}/answer`, { method: 'POST', body: { testId, answers } });
}

export function sendCourseMessage(authFetch, id, messages, subchapterId, signal) {
	return request(authFetch, `/api/courses/${id}/chat`, { method: 'POST', body: { messages, subchapterId }, signal });
}

export function saveCourseEditor(authFetch, id, course) {
	return request(authFetch, `/api/courses/${id}/editor`, { method: "PUT", body: course });
}

export async function uploadCourseMaterial(authFetch, id, file) {
	try {
		const response = await authFetch(`/api/courses/${id}/materials`, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
		const data = await response.json().catch(() => ({}));
		return response.ok ? { data } : { error: data.error || 'Nie udało się przesłać pliku' };
	} catch { return { error: 'Nie udało się przesłać pliku. Sprawdź połączenie i spróbuj ponownie' }; }
}

export function enroll(authFetch, idKurs) {
	return request(authFetch, `/api/courses/${idKurs}/enroll`, { method: "POST" });
}

export function getCategories(authFetch) {
	return request(authFetch, "/api/categories");
}

export function createCategory(authFetch, nazwa) {
	return request(authFetch, "/api/categories", { method: "POST", body: { nazwa } });
}

export function updateCategory(authFetch, id, nazwa) {
	return request(authFetch, `/api/categories/${id}`, { method: "PUT", body: { nazwa } });
}

export function deleteCategory(authFetch, id) {
	return request(authFetch, `/api/categories/${id}`, { method: "DELETE" });
}
