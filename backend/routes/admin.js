import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { getUserById, listAllUsers } from "../db/users.js";
import { archiveReport, listAllReports } from "../db/reports.js";
import { getCourseById, listCatalog } from "../db/courses.js";
import { deleteCourse } from "../services/courseDeletion.js";
import { deleteAccount } from "../services/account.js";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/users", asyncHandler(async (_req, res) => {
	res.status(200).json({ users: await listAllUsers() });
}));

router.delete("/users/:id", asyncHandler(async (req, res) => {
	const user = await getUserById(Number(req.params.id));
	if (!user) {
		return res.status(404).json({ error: "Użytkownik nie istnieje" });
	}
	if (user.czy_admin) {
		return res.status(403).json({ error: "Nie można usunąć konta administratora" });
	}

	const result = await deleteAccount(user);
	if (result.error) {
		return res.status(409).json({ error: "Nie udało się usunąć konta użytkownika" });
	}

	res.status(200).json({ message: "Konto użytkownika zostało usunięte" });
}));

router.get("/reports", asyncHandler(async (_req, res) => {
	res.status(200).json({ reports: await listAllReports() });
}));

router.patch("/reports/:id/archive", asyncHandler(async (req, res) => {
	if (!(await archiveReport(Number(req.params.id)))) {
		return res.status(404).json({ error: "Zgłoszenie nie istnieje" });
	}

	res.status(200).json({ message: "Zgłoszenie zostało zarchiwizowane" });
}));

router.get("/courses", asyncHandler(async (_req, res) => {
	res.status(200).json({ courses: await listCatalog() });
}));

router.delete("/courses/:id", asyncHandler(async (req, res) => {
	const course = await getCourseById(Number(req.params.id));
	if (!course) {
		return res.status(404).json({ error: "Kurs nie istnieje" });
	}

	await deleteCourse(course.id_kurs, course.autor);

	res.status(200).json({ message: "Kurs został usunięty" });
}));

export default router;
