import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { createReport, listReportsByUser } from "../db/reports.js";

const router = Router();

const TEMAT_MAX = 45;
const TRESC_MAX = 250;

router.use(requireAuth);

router.get("/", asyncHandler(async (req, res) => {
	res.status(200).json({ reports: await listReportsByUser(req.user.id_uzytkownik) });
}));

router.post("/", asyncHandler(async (req, res) => {
	if (req.user.czy_admin) {
		return res.status(403).json({ error: "Administrator nie wysyła zgłoszeń" });
	}

	const temat = typeof req.body?.temat === "string" ? req.body.temat.trim() : "";
	const tresc = typeof req.body?.tresc === "string" ? req.body.tresc.trim() : "";

	if (!temat || !tresc) {
		return res.status(400).json({ error: "Podaj temat i opis problemu" });
	}
	if (temat.length > TEMAT_MAX) {
		return res.status(400).json({ error: `Temat może mieć maksymalnie ${TEMAT_MAX} znaków` });
	}
	if (tresc.length > TRESC_MAX) {
		return res.status(400).json({ error: `Opis może mieć maksymalnie ${TRESC_MAX} znaków` });
	}

	await createReport(req.user.id_uzytkownik, temat, tresc);

	res.status(201).json({ message: "Zgłoszenie zostało wysłane do administratora" });
}));

export default router;
