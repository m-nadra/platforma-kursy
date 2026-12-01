import { query, queryOne } from './pool.js';
import { hashPassword } from '../auth/hashing.js';

export async function listUsers({ limit = 50, offset = 0 } = {}) {
  return query(
    `SELECT id_uzytkownik, nazwa, email, imie, nazwisko, kraj, wyksztalcenie, czy_admin, czy_weryfikacja
     FROM uzytkownicy
     ORDER BY id_uzytkownik
     LIMIT :limit OFFSET :offset`,
    { limit, offset }
  );
}

export async function getUserById(id) {
  return queryOne(
    `SELECT id_uzytkownik, nazwa, email, imie, nazwisko, kraj, wyksztalcenie, czy_admin, czy_weryfikacja
     FROM uzytkownicy
     WHERE id_uzytkownik = :id`,
    { id }
  );
}

export async function getUserByName(nazwa) {
  return queryOne(
    `SELECT id_uzytkownik, nazwa, email, imie, nazwisko, kraj, wyksztalcenie, czy_admin, czy_weryfikacja
     FROM uzytkownicy
     WHERE nazwa = :nazwa`,
    { nazwa }
  );
}

export async function getUserByEmail(email) {
  return queryOne(
    `SELECT id_uzytkownik, nazwa, email, imie, nazwisko, kraj, wyksztalcenie, czy_admin, czy_weryfikacja
     FROM uzytkownicy
     WHERE email = :email`,
    { email }
  );
}

export async function getUserCredentials(nazwa) {
  return queryOne(
    `SELECT id_uzytkownik, nazwa, email, haslo, czy_admin, czy_weryfikacja
     FROM uzytkownicy
     WHERE nazwa = :nazwa OR email = :nazwa`,
    { nazwa }
  );
}

export async function createUser({ nazwa, email, password }) {
  const haslo = await hashPassword(password);

  const result = await query(
    `INSERT INTO uzytkownicy (nazwa, haslo, email, czy_admin, czy_weryfikacja)
     VALUES (:nazwa, :haslo, :email, 0, 0)`,
    { nazwa, haslo, email }
  );

  return {
    id_uzytkownik: result.insertId,
    nazwa,
    email,
    czy_admin: 0,
    czy_weryfikacja: 0
  };
}

export async function getUserPasswordById(id) {
  return queryOne(
    `SELECT haslo
     FROM uzytkownicy
     WHERE id_uzytkownik = :id`,
    { id }
  );
}

export async function updateUserProfile(id, { nazwa, email, imie, nazwisko, kraj, wyksztalcenie }) {
  await query(
    `UPDATE uzytkownicy
     SET nazwa = :nazwa, email = :email, imie = :imie, nazwisko = :nazwisko,
         kraj = :kraj, wyksztalcenie = :wyksztalcenie
     WHERE id_uzytkownik = :id`,
    { id, nazwa, email, imie, nazwisko, kraj, wyksztalcenie }
  );

  return getUserById(id);
}

export async function updateUserPassword(id, password) {
  const haslo = await hashPassword(password);

  await query(
    `UPDATE uzytkownicy
     SET haslo = :haslo
     WHERE id_uzytkownik = :id`,
    { id, haslo }
  );
}

export async function setUserVerification(id, enabled) {
  await query(
    `UPDATE uzytkownicy
     SET czy_weryfikacja = :enabled
     WHERE id_uzytkownik = :id`,
    { id, enabled: enabled ? 1 : 0 }
  );

  return getUserById(id);
}

export async function deleteUser(id) {
  await query(
    `DELETE FROM uzytkownicy
     WHERE id_uzytkownik = :id`,
    { id }
  );
}

export async function ensureAdminUser() {
  const existing = await queryOne(
    `SELECT id_uzytkownik FROM uzytkownicy WHERE nazwa = :nazwa`,
    { nazwa: 'admin' }
  );
  if (existing) return false;

  const password = process.env.ADMIN_USER_PASSWORD;
  const email = process.env.ADMIN_EMAIL;
  if (!password || !email) {
    throw new Error("ADMIN_USER_PASSWORD or ADMIN_EMAIL not set")
  }

  const haslo = await hashPassword(password);
  await query(
    `INSERT INTO uzytkownicy (nazwa, haslo, email, czy_admin, czy_weryfikacja)
     VALUES (:nazwa, :haslo, :email, 1, 0)`,
    { nazwa: 'admin', haslo, email }
  );
  return true;
}

export async function listAdmins() {
  return query(
    `SELECT id_uzytkownik, nazwa, email, imie, nazwisko
     FROM uzytkownicy
     WHERE czy_admin = 1
     ORDER BY nazwa`
  );
}

export async function listAllUsers() {
  return query(
    `SELECT u.id_uzytkownik, u.nazwa, u.email, u.imie, u.nazwisko, u.czy_admin,
            COUNT(k.id_kurs) AS ile_kursow
     FROM uzytkownicy u
     LEFT JOIN kursy k ON k.autor = u.id_uzytkownik
     GROUP BY u.id_uzytkownik, u.nazwa, u.email, u.imie, u.nazwisko, u.czy_admin
     ORDER BY u.czy_admin DESC, u.nazwa`
  );
}

export async function deleteUserTestAnswers(idUzytkownik) {
  await query(
    `DELETE po FROM podejscie_odpowiedz po
     JOIN testy_podejscia tp ON tp.id_testy_podejscia = po.id_testy_podejscia
     WHERE tp.id_uzytkownik = :idUzytkownik`,
    { idUzytkownik }
  );
}
