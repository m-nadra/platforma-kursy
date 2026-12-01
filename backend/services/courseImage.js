import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";

const uploadDirectory = process.env.UPLOADS_DIR || "/uploads";

export function parseCourseImage(image) {
	if (image == null) return null;
	if (typeof image !== "string") throw new Error("Nieprawidłowa miniatura");
	const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
	if (!match) throw new Error("Wybierz obraz PNG, JPEG lub WebP");
	const buffer = Buffer.from(match[2], "base64");
	if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
		throw new Error("Miniatura może mieć maksymalnie 2 MB");
	}
	const valid = match[1] === "png"
		? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
		: match[1] === "jpeg"
			? buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255
			: buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
	if (!valid) throw new Error("Plik nie jest poprawnym obrazem PNG, JPEG lub WebP");
	return { buffer, filename: `${randomUUID()}.${match[1] === "jpeg" ? "jpg" : match[1]}` };
}

export async function saveCourseImage(image) {
	await mkdir(uploadDirectory, { recursive: true });
	await writeFile(path.join(uploadDirectory, image.filename), image.buffer, { flag: "wx" });
}

export async function removeCourseImage(filename) {
	await unlink(path.join(uploadDirectory, filename));
}
