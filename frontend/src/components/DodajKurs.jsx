import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { getCategories } from "@/catalog/catalog";

export default function DodajKurs({ onClose, onCreated }) {
 const { authFetch } = useAuth();
 const dialog = useRef(null);
 const [categories, setCategories] = useState([]);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState(null);
 const [saving, setSaving] = useState(false);
 const [file, setFile] = useState(null);
 const [preview, setPreview] = useState(null);
 useEffect(() => {
  dialog.current.showModal();
  let active = true;
  getCategories(authFetch).then(({ data, error }) => {
   if (active) { setCategories(data?.categories ?? []); setError(error); setLoading(false); }
  });
  return () => { active = false; };
 }, [authFetch]);
 useEffect(() => {
  if (!file) { setPreview(null); return; }
  const url = URL.createObjectURL(file); setPreview(url);
  return () => URL.revokeObjectURL(url);
 }, [file]);
 async function submit(event) {
  event.preventDefault();
  if (saving) return;
  setError(null); setSaving(true);
  try {
   const values = new FormData(event.currentTarget);
   let image = null;
   if (file) image = await new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file);
   });
   const response = await authFetch('/api/courses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: values.get('title'), category: Number(values.get('category')), image }) });
   const data = await response.json();
   if (!response.ok) throw new Error(data.error || 'Nie udało się dodać kursu');
   onCreated(data.course);
  } catch (err) { setError(err.message || 'Nie udało się dodać kursu'); }
  finally { setSaving(false); }
 }
 const field = 'mt-1 w-full rounded-md border border-gray-300 px-3 py-2';
 return <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!saving) onClose(); }} className="fixed inset-0 m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl backdrop:bg-black/40" aria-labelledby="new-course-title">
  <h2 id="new-course-title" className="text-xl font-semibold">Dodaj kurs</h2>
  <form onSubmit={submit} className="mt-4 space-y-4">
   <label className="block">Nazwa kursu<input autoFocus name="title" required maxLength={45} className={field} /></label>
   <label className="block">Kategoria<select name="category" required disabled={loading} defaultValue="" className={field}><option value="" disabled>{loading ? 'Ładowanie kategorii...' : 'Wybierz kategorię'}</option>{categories.map(c => <option key={c.id_kategoria_kursu} value={c.id_kategoria_kursu}>{c.nazwa}</option>)}</select></label>
   {!loading && categories.length === 0 && <p className="text-sm text-gray-600">Brak kategorii. Administrator musi najpierw dodać kategorię.</p>}
   <label className="block">Miniatura (opcjonalnie)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={saving} className="mt-1 block w-full cursor-pointer rounded-md text-sm text-gray-600 file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-gray-300 file:bg-white file:px-4 file:py-2 file:font-medium file:text-gray-700 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-60 disabled:file:cursor-not-allowed" onChange={event => {
    const selected = event.target.files?.[0];
    if (selected && (!['image/png','image/jpeg','image/webp'].includes(selected.type) || selected.size > 2 * 1024 * 1024)) {
     setError('Wybierz obraz PNG, JPEG lub WebP do 2 MB'); event.target.value = ''; setFile(null); return;
    }
    setError(null); setFile(selected ?? null);
   }} /></label>
   <p className="text-xs text-gray-500">PNG, JPEG lub WebP, maksymalnie 2 MB.</p>
   {preview && <img src={preview} alt="Podgląd miniaturki" className="aspect-video w-full rounded-md object-cover" />}
   {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
   <div className="flex justify-end gap-3"><button type="button" disabled={saving} onClick={onClose} className="cursor-pointer rounded-md border border-gray-300 px-4 py-2 disabled:cursor-not-allowed disabled:opacity-60">Anuluj</button><button disabled={saving || loading || !categories.length} className="cursor-pointer rounded-md bg-blue-600 px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-60">{saving ? 'Zapisywanie...' : 'Dodaj kurs'}</button></div>
  </form>
 </dialog>;
}
