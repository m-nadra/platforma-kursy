import { Router, raw } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { createCourse, getCourseById, listCatalog, listCategories, listCoursesByAuthor } from "../db/courses.js";
import { parseCourseImage, saveCourseImage, removeCourseImage } from "../services/courseImage.js";
import { createEnrollment, getEnrollment, listEnrollmentsByUser } from "../db/enrollments.js";
import { getCourseStructure } from "../db/chapters.js";
import { saveCourseEditor, validateCourseEditor } from "../services/courseEditor.js";
import { deleteCourse } from "../services/courseDeletion.js";
import { saveCourseMedia } from "../services/courseMedia.js";
import { gradeCourseQuiz } from "../services/courseQuiz.js";
import { completeViewedSubchapter, getCourseCompletion } from "../services/courseProgress.js";

const router = Router();

const canEdit = (course, user) => course.autor === user.id_uzytkownik || Boolean(user.czy_admin);

router.post('/:id/subchapters/:subchapterId/complete', requireAuth, asyncHandler(async (req, res) => {
	const courseId = Number(req.params.id);
	const subchapterId = Number(req.params.subchapterId);
	if (![courseId, subchapterId].every(value => Number.isSafeInteger(value) && value > 0)) return res.status(400).json({ error: 'Nieprawidłowy kurs lub podrozdział' });
	try { res.json({ progress: await completeViewedSubchapter(req.user.id_uzytkownik, courseId, subchapterId) }); }
	catch (error) { if (error.status) return res.status(error.status).json({ error: error.message }); throw error; }
}));

router.post('/:id/subchapters/:subchapterId/answer', requireAuth, asyncHandler(async (req, res) => {
	const id = Number(req.params.id);
	const subchapterId = Number(req.params.subchapterId);
	const { testId, answers } = req.body ?? {};
	if (![id, subchapterId, testId].every(value => Number.isSafeInteger(value) && value > 0) || !Array.isArray(answers) || !answers.length || answers.length > 500 || !answers.every(value => Number.isSafeInteger(value) && value > 0) || new Set(answers).size !== answers.length) return res.status(400).json({ error: 'Wybierz odpowiedzi na pytania testu' });
	try { res.json(await gradeCourseQuiz(req.user.id_uzytkownik, id, subchapterId, testId, answers)); }
	catch (error) { if (error.status) return res.status(error.status).json({ error: error.message }); throw error; }
}));

const readMedia = raw({ type: () => true, limit: '10mb' });
router.post('/:id/materials', requireAuth, asyncHandler(async (req, res, next) => {
	const id = Number(req.params.id);
	if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Nieprawidłowy kurs' });
	const course = await getCourseById(id);
	if (!course) return res.status(404).json({ error: 'Kurs nie istnieje' });
	if (!canEdit(course, req.user)) return res.status(403).json({ error: 'Możesz edytować tylko własne kursy' });
	req.course = course;
	const mime = req.get('Content-Type')?.split(';')[0];
	if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) return res.status(400).json({ error: 'Nieobsługiwany format pliku. Film dodaj przez adres URL' });
	next();
}), (req, res, next) => readMedia(req, res, error => {
	if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'Obraz może mieć maksymalnie 10 MB' });
	if (error) return next(error);
	next();
}), asyncHandler(async (req, res) => {
	try {
		const material = await saveCourseMedia(Number(req.params.id), req.course.autor, req.body, req.get('Content-Type').split(';')[0]);
		res.status(201).json(material);
	} catch (error) {
		if (error.status) return res.status(error.status).json({ error: error.message });
		throw error;
	}
}));

router.get("/:id/content", requireAuth, asyncHandler(async (req, res) => {
	const id = Number(req.params.id);
	if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Nieprawidłowy kurs" });
	const course = await getCourseById(id);
	if (!course) return res.status(404).json({ error: "Kurs nie istnieje" });
	if (!await getEnrollment(req.user.id_uzytkownik, id)) return res.status(403).json({ error: "Zapisz się na kurs, aby zobaczyć jego zawartość" });
	const [rozdzialy, progress] = await Promise.all([
		getCourseStructure(id, { includeSolutions: false }),
		getCourseCompletion(req.user.id_uzytkownik, id),
	]);
	res.json({ course: { ...course, rozdzialy, postep: progress.postep, completedSubchapterIds: progress.completedSubchapterIds } });
}));

router.delete("/:id", requireAuth, asyncHandler(async (req, res) => {
	const id = Number(req.params.id);
	if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Nieprawidłowy kurs" });
	const result = await deleteCourse(id, req.user.id_uzytkownik);
	if (result.status !== 200) return res.status(result.status).json({ error: result.status === 403 ? "Możesz usuwać tylko własne kursy" : "Kurs nie istnieje" });
	res.json({ message: "Usunięto kurs" });
}));

router.get("/:id/editor", requireAuth, asyncHandler(async (req, res) => {
	const id = Number(req.params.id);
	if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Nieprawidłowy kurs" });
	const course = await getCourseById(id);
	if (!course) return res.status(404).json({ error: "Kurs nie istnieje" });
	if (!canEdit(course, req.user)) return res.status(403).json({ error: "Możesz edytować tylko własne kursy" });
	res.json({ course: { ...course, rozdzialy: await getCourseStructure(id) } });
}));

router.put("/:id/editor", requireAuth, asyncHandler(async (req, res) => {
	const id = Number(req.params.id);
	if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Nieprawidłowy kurs' });
	const course = await getCourseById(id);
	if (!course) return res.status(404).json({ error: 'Kurs nie istnieje' });
	if (!canEdit(course, req.user)) return res.status(403).json({ error: 'Możesz edytować tylko własne kursy' });
	if (!Number.isSafeInteger(id) || id <= 0 || !validateCourseEditor(req.body)) return res.status(400).json({ error: "Sprawdź nazwy, treści i materiały. Test wymaga pytania (do 50 znaków), co najmniej dwóch odpowiedzi (do 45 znaków każda) i zaznaczenia poprawnych odpowiedzi" });
	try {
		const result = await saveCourseEditor(id, course.autor, req.body);
		if (result.status !== 200) return res.status(result.status).json({ error: result.status === 403 ? "Możesz edytować tylko własne kursy" : "Kurs nie istnieje" });
		res.json({ message: "Zapisano kurs" });
	} catch (error) {
		if (error.status === 400) return res.status(400).json({ error: error.message });
		if (error.code === "ER_ROW_IS_REFERENCED_2") return res.status(409).json({ error: "Nie można usunąć podrozdziału powiązanego z postępami uczestników lub testem" });
		throw error;
	}
}));

router.post("/", requireAuth, asyncHandler(async (req, res) => {
	const { title, category, image } = req.body ?? {};
	const nazwa = typeof title === "string" ? title.trim() : "";
	if (!nazwa || [...nazwa].length > 45) {
		return res.status(400).json({ error: "Podaj nazwę kursu o długości od 1 do 45 znaków" });
	}
	if (!Number.isSafeInteger(category) || category <= 0) {
		return res.status(400).json({ error: "Wybierz kategorię kursu" });
	}
	const categories = await listCategories();
	if (!categories.some((item) => item.id_kategoria_kursu === category)) {
		return res.status(400).json({ error: "Wybrana kategoria nie istnieje" });
	}
	let thumbnail;
	try {
		thumbnail = parseCourseImage(image);
	} catch (error) {
		return res.status(400).json({ error: error.message });
	}
	if (thumbnail) await saveCourseImage(thumbnail);
	let id;
	try {
		id = await createCourse({ nazwa, idKategoria: category, idAutor: req.user.id_uzytkownik, obraz: thumbnail?.filename ?? null });
	} catch (error) {
		if (thumbnail) await removeCourseImage(thumbnail.filename);
		throw error;
	}
	res.status(201).json({ message: "Dodano kurs", course: await getCourseById(id) });
}));

router.get("/", asyncHandler(async (req, res) => {
	const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
	const idKategoria = Number(req.query.category) || null;
	const sort = typeof req.query.sort === "string" ? req.query.sort : "najnowsze";

	const courses = await listCatalog({ search, idKategoria, sort });

	res.status(200).json({ courses });
}));

router.get("/created", requireAuth, asyncHandler(async (req, res) => {
	const courses = await listCoursesByAuthor(req.user.id_uzytkownik);
	res.status(200).json({ courses });
}));

router.get("/enrolled", requireAuth, asyncHandler(async (req, res) => {
	const enrollments = await listEnrollmentsByUser(req.user.id_uzytkownik);

	res.status(200).json({
		ids: enrollments.map((e) => e.id_kurs),
		courses: enrollments,
	});
}));

router.post("/:id/enroll", requireAuth, asyncHandler(async (req, res) => {
	if (req.user.czy_admin) {
		return res.status(403).json({ error: "Administrator nie może zapisywać się na kursy" });
	}

	const course = await getCourseById(Number(req.params.id));
	if (!course) {
		return res.status(404).json({ error: "Kurs nie istnieje" });
	}

	try {
		await createEnrollment(req.user.id_uzytkownik, course.id_kurs);
	} catch (err) {
		if (err.code === "ER_DUP_ENTRY") {
			return res.status(409).json({ error: "Jesteś już zapisany na ten kurs" });
		}
		throw err;
	}

	res.status(201).json({ message: "Zapisano na kurs" });
}));

export default router;
