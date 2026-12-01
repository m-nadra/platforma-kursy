import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useAuth } from "@/auth/AuthContext";
import { getCategories, getCourseEditor, saveCourseEditor, uploadCourseMaterial } from "@/catalog/catalog";
import CourseMediaPreview from "@/components/CourseMediaPreview";
import QuizEditor, { quizReady, createQuizQuestion } from "@/components/QuizEditor";

const paths = {
 edit: <><path d="M12 5H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="m16 3 5 5M10 14l-1 5 5-1L23 9a3.5 3.5 0 0 0-5-5Z" /></>,
 close: <path d="m5 5 18 18M23 5 5 23" />,
 plus: <path d="M14 6v16M6 14h16" />,
 add: <><rect x="4" y="4" width="20" height="20" rx="1" /><path d="M14 9v10M9 14h10" /></>,
 menu: <><path d="M8 6h18M8 14h18M8 22h18" /><path d="M2 6h.1M2 14h.1M2 22h.1" /></>,
 up: <path d="M14 25V3M4 13 14 3l10 10" />,
 down: <path d="M14 3v22M4 15l10 10 10-10" />,
 chevron: <path d="m5 10 9 9 9-9" />,
};

function Icon({ name, className = "h-7 w-7" }) {
 return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{paths[name]}</svg>;
}

function IconButton({ icon, label, onClick, className = "", disabled = false }) {
 return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded p-1 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-30 ${className}`}><Icon name={icon} /></button>;
}

const key = () => crypto.randomUUID();
const hydrate = course => ({ ...course, rozdzialy: course.rozdzialy.map(chapter => ({ ...chapter, _key: key(), podrozdzialy: chapter.podrozdzialy.map(sub => ({ ...sub, _key: key(), materialy: sub.materialy.map(material => ({ ...material, _key: key() })) })) })) });

export default function EdycjaKursu() {
 const { id } = useParams();
 const { authFetch, user } = useAuth();
 const backPath = user?.isAdmin ? "/admin" : "/moje-kursy";
 const navigate = useNavigate();
 const [course, setCourse] = useState(null);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState(null);
 const [message, setMessage] = useState(null);
 const [saving, setSaving] = useState(false);
 const [dirty, setDirty] = useState(false);
 const [sidebar, setSidebar] = useState(true);
 const [activeKey, setActiveKey] = useState(null);
 const [editingTitle, setEditingTitle] = useState(null);
 const [editingMaterial, setEditingMaterial] = useState(null);
 const [addMenu, setAddMenu] = useState(false);
 const [retry, setRetry] = useState(0);
 const [categories, setCategories] = useState([]);
 const [categoriesError, setCategoriesError] = useState(null);
 const [thumbnailFile, setThumbnailFile] = useState(null);
 const [uploading, setUploading] = useState(0);
 const thumbnailInput = useRef(null);
 const chapter = course?.rozdzialy.find(item => item.podrozdzialy.some(sub => sub._key === activeKey));
 const selected = chapter?.podrozdzialy.find(sub => sub._key === activeKey);

 useEffect(() => {
  let active = true;
  getCategories(authFetch).then(({ data, error }) => {
   if (!active) return;
   setCategoriesError(error ?? null);
   if (data) setCategories(data.categories);
  });
  return () => { active = false; };
 }, [authFetch, retry]);


 useEffect(() => {
  let active = true;
  setLoading(true); setError(null);
  getCourseEditor(authFetch, id).then(({ data, error }) => {
   if (!active) return;
   if (error) setError(error);
   else {
    const next = hydrate(data.course); setCourse(next); setDirty(false);
    setActiveKey(next.rozdzialy.flatMap(ch => ch.podrozdzialy)[0]?._key ?? null);
   }
   setLoading(false);
  });
  return () => { active = false; };
 }, [authFetch, id, retry]);

 useEffect(() => {
  if (!dirty) return;
  const warn = event => { event.preventDefault(); event.returnValue = ""; };
  window.addEventListener("beforeunload", warn);
  return () => window.removeEventListener("beforeunload", warn);
 }, [dirty]);

 function update(action) {
  setCourse(current => action(current)); setDirty(true); setMessage(null); setError(null);
 }
 function updateChapter(chapterKey, action) {
  update(current => ({ ...current, rozdzialy: current.rozdzialy.map(ch => ch._key === chapterKey ? action(ch) : ch) }));
 }
 function updateSub(action) {
  updateChapter(chapter._key, ch => ({ ...ch, podrozdzialy: ch.podrozdzialy.map(sub => sub._key === activeKey ? action(sub) : sub) }));
 }
 function addChapter() {
  update(current => ({ ...current, rozdzialy: [...current.rozdzialy, { _key: key(), nazwa: "Nowy rozdział", podrozdzialy: [] }] }));
 }
 function addSub(chapterKey, kind = 'material') {
  const sub = { _key: key(), nazwa: kind === 'test' ? 'Nowy test' : 'Nowy podrozdział', rodzaj: kind, materialy: [] };
  if (kind === 'test') sub.test = { pytania: [createQuizQuestion()] };
  updateChapter(chapterKey, ch => ({ ...ch, podrozdzialy: [...ch.podrozdzialy, sub] }));
  setActiveKey(sub._key); setEditingMaterial(null);
 }
 function removeChapter(ch) {
  if (!window.confirm(`Usunąć rozdział „${ch.nazwa}” wraz z podrozdziałami? Zmiana zostanie utrwalona po zapisaniu kursu.`)) return;
  update(current => ({ ...current, rozdzialy: current.rozdzialy.filter(item => item._key !== ch._key) }));
 }
 function removeSub(ch, sub) {
  if (!window.confirm(`Usunąć podrozdział „${sub.nazwa}”? Zmiana zostanie utrwalona po zapisaniu kursu.`)) return;
  updateChapter(ch._key, item => ({ ...item, podrozdzialy: item.podrozdzialy.filter(s => s._key !== sub._key) }));
 }
 function addMaterial(type) {
  const material = { _key: key(), rodzaj: type, zawartosc: "" };
  updateSub(sub => ({ ...sub, materialy: [...sub.materialy, material] }));
  setEditingMaterial(material._key); setAddMenu(false);
 }
 async function selectMaterialFile(event, material) {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  const types = ['image/png','image/jpeg','image/webp'];
  if (!types.includes(file.type) || file.size === 0 || file.size > 10 * 1024 * 1024) {
   setError('Wybierz obraz PNG, JPEG lub WebP do 10 MB');
   input.value = ''; return;
  }
  const chapterKey = chapter._key;
  const subKey = selected._key;
  setUploading(value => value + 1); setDirty(true); setError(null); setMessage(null);
  try {
   const { data, error } = await uploadCourseMaterial(authFetch, id, file);
   if (error) { setError(error); input.value = ''; return; }
   updateChapter(chapterKey, ch => ({ ...ch, podrozdzialy: ch.podrozdzialy.map(sub => sub._key === subKey ? { ...sub, materialy: sub.materialy.map(item => item._key === material._key ? { ...item, zawartosc: data.url } : item) } : sub) }));
  } finally { setUploading(value => value - 1); }
 }
 function moveMaterial(index, offset) {
  updateSub(sub => {
   const materialy = [...sub.materialy];
   [materialy[index], materialy[index + offset]] = [materialy[index + offset], materialy[index]];
   return { ...sub, materialy };
  });
 }
 async function save() {
  if (saving || uploading > 0) return;
  if (!course.nazwa.trim() || course.rozdzialy.some(ch => !ch.nazwa.trim() || ch.podrozdzialy.some(sub => !sub.nazwa.trim()))) {
   setError("Uzupełnij nazwę kursu, rozdziałów i podrozdziałów"); return;
  }
  setSaving(true); setError(null); setMessage(null);
  if (course.rozdzialy.some(ch => ch.podrozdzialy.some(sub => sub.rodzaj === 'test' && !quizReady(sub.test)))) {
   setError('Uzupełnij wszystkie pytania. Każde musi mieć co najmniej dwie odpowiedzi i zaznaczone poprawne odpowiedzi'); setSaving(false); return;
  }
  const ci = course.rozdzialy.findIndex(ch => ch._key === chapter?._key);
  const si = chapter?.podrozdzialy.findIndex(sub => sub._key === activeKey) ?? -1;
  try {
  let image;
  if (thumbnailFile) image = await new Promise((resolve, reject) => {
   const reader = new FileReader();
   reader.onload = () => resolve(reader.result);
   reader.onerror = () => reject(new Error('Nie udało się odczytać miniatury'));
   reader.readAsDataURL(thumbnailFile);
  });
  const result = await saveCourseEditor(authFetch, id, { ...course, image });
  if (result.error) setError(result.error);
  else {
   setDirty(false); setMessage(result.data.message);
   const refreshed = await getCourseEditor(authFetch, id);
   if (refreshed.error) { setCourse(null); setError(refreshed.error); }
   else {
    const next = hydrate(refreshed.data.course); setCourse(next);
    setActiveKey(next.rozdzialy[ci]?.podrozdzialy[si]?._key ?? null);
    setEditingMaterial(null);
    setThumbnailFile(null);
    if (thumbnailInput.current) thumbnailInput.current.value = '';
   }
  }
  } catch (error) { setError(error.message || 'Nie udało się zapisać kursu'); }
  finally { setSaving(false); }
 }
 function close() {
  if (dirty && !window.confirm("Masz niezapisane zmiany. Opuścić edytor?")) return;
  navigate(backPath, { state: { section: "kursy" } });
 }

 if (loading) return <p role="status" className="p-8 text-gray-600">Ładowanie edytora kursu...</p>;
 if (!course) return <main className="p-8"><p role="alert" className="text-red-600">{error}</p><button type="button" onClick={() => setRetry(value => value + 1)} className="mt-4 mr-6 cursor-pointer text-blue-600">Spróbuj ponownie</button><button type="button" onClick={close} className="mt-4 cursor-pointer text-blue-600">{user?.isAdmin ? "Panel administratora" : "Moje kursy"}</button></main>;

 return <fieldset disabled={saving} className="m-0 h-dvh min-w-0 overflow-hidden border-0 bg-white p-0 text-[#222] disabled:opacity-70">
  <div className="flex h-dvh min-h-0 min-w-0 overflow-hidden">
  {sidebar && <aside tabIndex={0} className="flex h-full min-h-0 w-72 shrink-0 flex-col overflow-y-auto overscroll-contain bg-[#f5f5f5] pb-8 sm:w-[340px]" aria-label="Struktura kursu">
   <h1 className="px-6 py-6">
    <label className="block text-sm font-medium text-gray-600">Nazwa kursu
     <input maxLength={45} value={course.nazwa} onChange={event => update(current => ({ ...current, nazwa: event.target.value }))} className="mt-1 min-w-0 w-full rounded border border-gray-300 bg-white px-2 py-1 text-2xl font-semibold text-gray-900 focus:border-blue-600 focus:outline-none" />
    </label>
   </h1>
   <nav className="mt-3" aria-label="Rozdziały i podrozdziały">
    {course.rozdzialy.map(ch => <div key={ch._key} className="mb-5">
     <div className="flex items-center gap-1 px-6">
      {editingTitle === ch._key ? (
       <input autoFocus aria-label="Tytuł rozdziału" maxLength={45} value={ch.nazwa} onChange={event => updateChapter(ch._key, item => ({ ...item, nazwa: event.target.value }))} onBlur={() => setEditingTitle(null)} onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur(); }} className="min-w-0 w-full flex-1 rounded border border-blue-600 bg-white px-1 py-1 text-base font-semibold outline-none" />
      ) : (
       <span className="min-w-0 flex-1 break-words px-1 py-1 text-base font-semibold">{ch.nazwa}</span>
      )}
      <IconButton icon="edit" label={`Edytuj tytuł rozdziału: ${ch.nazwa}`} onClick={() => setEditingTitle(ch._key)} className="text-blue-700 [&_svg]:h-4 [&_svg]:w-4" />
      <IconButton icon="close" label={`Usuń rozdział: ${ch.nazwa}`} onClick={() => removeChapter(ch)} className="text-red-600 [&_svg]:h-4 [&_svg]:w-4" />
     </div>
     <ul className="mt-3 space-y-2">
      {ch.podrozdzialy.map(sub => <li key={sub._key} className={`flex items-center gap-1 border px-5 pl-10 ${sub._key === activeKey ? 'border-gray-400 bg-white' : 'border-transparent'}`}>
       {editingTitle === sub._key ? <input
        autoFocus
        aria-label="Tytuł podrozdziału"
        maxLength={45}
        value={sub.nazwa}
        onChange={event => updateChapter(ch._key, item => ({ ...item, podrozdzialy: item.podrozdzialy.map(s => s._key === sub._key ? { ...s, nazwa: event.target.value } : s) }))}
        onBlur={() => setEditingTitle(null)}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur(); }}
        className="min-w-0 w-full flex-1 rounded border border-blue-600 bg-white px-1 py-1 text-base outline-none"
       /> : <button type="button" onClick={() => { setActiveKey(sub._key); setEditingMaterial(null); setAddMenu(false); }} aria-current={sub._key === activeKey ? 'page' : undefined} className="min-w-0 flex-1 cursor-pointer break-words px-1 py-1 text-left text-base">{sub.nazwa}</button>}
       {sub.rodzaj === 'test' && <span className="text-xs font-medium text-blue-700">Test</span>}
       <IconButton icon="edit" label={`Edytuj tytuł podrozdziału: ${sub.nazwa}`} onClick={() => { setActiveKey(sub._key); setEditingTitle(sub._key); setEditingMaterial(null); setAddMenu(false); }} className="text-blue-700 [&_svg]:h-4 [&_svg]:w-4" />
       <IconButton icon="close" label={`Usuń podrozdział: ${sub.nazwa}`} onClick={() => removeSub(ch, sub)} className="text-red-600 [&_svg]:h-4 [&_svg]:w-4" />
      </li>)}
     </ul>
     <div className="mt-3 flex flex-wrap justify-center gap-1">
      <button type="button" onClick={() => addSub(ch._key)} className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-sm font-medium text-blue-700"><Icon name="add" className="h-5 w-5" />Dodaj podrozdział</button>
      <button type="button" onClick={() => addSub(ch._key, 'test')} className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-sm font-medium text-blue-700"><Icon name="add" className="h-5 w-5" />Dodaj test</button>
     </div>
    </div>)}
   </nav>
   {!course.rozdzialy.length && <p className="px-7 text-sm text-gray-600">Dodaj pierwszy rozdział kursu.</p>}
   <div className="mt-3 flex justify-center"><button type="button" onClick={addChapter} className="flex cursor-pointer items-center gap-2 rounded px-3 py-2 font-medium"><Icon name="plus" className="h-7 w-7 rounded-full border-2 border-current" />Dodaj rozdział</button></div>
   <div className="mt-auto space-y-4 px-6 pt-6">
    <label className="block text-sm font-medium text-gray-700">Kategoria
     <select value={course.id_kategoria_kursu} onChange={event => update(current => ({ ...current, id_kategoria_kursu: Number(event.target.value) }))} className="mt-1 w-full cursor-pointer rounded-md border border-gray-300 bg-white px-3 py-2 text-base focus:border-blue-600 focus:outline-none">
      {!categories.some(item => item.id_kategoria_kursu === course.id_kategoria_kursu) && <option value={course.id_kategoria_kursu}>{course.kategoria}</option>}
      {categories.map(item => <option key={item.id_kategoria_kursu} value={item.id_kategoria_kursu}>{item.nazwa}</option>)}
     </select>
    </label>
    {categoriesError && <p role="alert" className="text-sm text-red-600">{categoriesError}</p>}
    <label className="block text-sm font-medium text-gray-700">Miniatura (opcjonalnie)
     <input ref={thumbnailInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
      const file = event.target.files?.[0];
      if (file && (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)) {
       setError('Wybierz obraz PNG, JPEG lub WebP do 2 MB'); event.target.value = ''; setThumbnailFile(null); return;
      }
      setThumbnailFile(file ?? null);
      if (file) { setDirty(true); setMessage(null); setError(null); }
     }} className="mt-2 block w-full cursor-pointer text-sm text-gray-600 file:mr-2 file:cursor-pointer file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-gray-700" />
    </label>
    <button type="button" onClick={save} disabled={uploading > 0} className="w-full cursor-pointer rounded-lg bg-blue-700 px-3 py-2 text-lg text-white disabled:cursor-not-allowed disabled:opacity-60">{saving ? 'Zapisywanie...' : uploading > 0 ? 'Przesyłanie pliku...' : 'Zapisz kurs'}</button>
   </div>
  </aside>}
  <div className="flex w-[72px] shrink-0 flex-col items-center gap-4 pt-8">
   <IconButton icon="close" label="Zamknij edytor" onClick={close} className="[&_svg]:h-10 [&_svg]:w-10" />
   <IconButton icon="menu" label={sidebar ? 'Ukryj spis treści' : 'Pokaż spis treści'} onClick={() => setSidebar(value => !value)} className="[&_svg]:h-10 [&_svg]:w-10" />
  </div>
  <main tabIndex={0} aria-label="Treść kursu" className="h-full min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-3 py-10 sm:px-7 lg:pr-16">
   {error && <p role="alert" className="mb-5 rounded border border-red-200 bg-red-50 p-3 text-red-700">{error}</p>}
   {message && <p role="status" className="mb-5 rounded border border-green-200 bg-green-50 p-3 text-green-700">{message}</p>}
   {uploading > 0 && <p role="status" className="mb-5 text-gray-600">Przesyłanie pliku...</p>}
   {!selected ? <p className="rounded-lg border border-gray-200 p-6 text-gray-600">Wybierz podrozdział z listy po lewej lub dodaj nowy.</p> : <>
    <h2 className="sr-only">{selected.nazwa}</h2>
    {selected.rodzaj === 'test' ? <div className="rounded-lg border border-gray-300 p-5">
     <h2 className="mb-4 text-xl font-semibold">{selected.nazwa}</h2>
     <QuizEditor quiz={selected.test || { pytania: [createQuizQuestion()] }} onChange={quiz => updateSub(sub => ({ ...sub, test: quiz }))} />
    </div> : <>
     <div className="space-y-5">
      {selected.materialy.map((material, index) => <article key={material._key} className="rounded-lg border border-gray-300 px-5 pt-5 pb-4">
       {editingMaterial === material._key ? <div>
        {material.rodzaj === 'tekst' ? <label className="block text-sm font-medium">Treść tekstu
         <textarea autoFocus rows={material.rodzaj === 'tekst' ? 5 : 2} maxLength={500} value={material.zawartosc} onChange={event => updateSub(sub => ({ ...sub, materialy: sub.materialy.map(item => item._key === material._key ? { ...item, zawartosc: event.target.value } : item) }))} className="mt-2 w-full resize-y rounded border border-gray-300 p-3 text-base focus:border-blue-600 focus:outline-none" />
        </label> : material.rodzaj === 'film' ? <div className="space-y-4">
         <label className="block text-sm font-medium">Adres URL filmu
          <input type="url" autoFocus maxLength={500} value={material.zawartosc} placeholder="https://..." onChange={event => updateSub(sub => ({ ...sub, materialy: sub.materialy.map(item => item._key === material._key ? { ...item, zawartosc: event.target.value } : item) }))} className="mt-2 w-full rounded border border-gray-300 px-3 py-2 text-base focus:border-blue-600 focus:outline-none" />
         </label>
        </div> : <div className="space-y-4">
         <label className="block text-sm font-medium">Wybierz obraz z urządzenia
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading > 0} onChange={event => selectMaterialFile(event, material)} className="mt-2 block w-full cursor-pointer text-sm text-gray-600 file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-gray-300 file:bg-white file:px-4 file:py-2 file:text-gray-700 disabled:cursor-not-allowed disabled:opacity-60" />
         </label>
         {material.zawartosc && <CourseMediaPreview material={material} />}
        </div>}
        <div className="mt-2 flex items-center justify-between gap-3">{material.rodzaj === 'tekst' ? <span className="text-sm text-gray-500">{material.zawartosc.length}/500 znaków</span> : <span />}<button type="button" disabled={uploading > 0 || (material.rodzaj !== 'tekst' && !material.zawartosc)} onClick={() => setEditingMaterial(null)} className="cursor-pointer rounded bg-blue-700 px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-60">Gotowe</button></div>
       </div> : material.rodzaj === 'tekst' ? <p className="min-h-20 whitespace-pre-wrap break-words text-base leading-relaxed">{material.zawartosc || 'Pusty blok tekstu — kliknij ikonę edycji.'}</p> : <CourseMediaPreview material={material} />}
       <div className="mt-6 flex flex-wrap justify-end gap-4 sm:gap-6">
        <IconButton icon="down" label="Przenieś materiał niżej" disabled={index === selected.materialy.length - 1} onClick={() => moveMaterial(index, 1)} />
        <IconButton icon="up" label="Przenieś materiał wyżej" disabled={index === 0} onClick={() => moveMaterial(index, -1)} />
        <IconButton icon="edit" label="Edytuj materiał" onClick={() => setEditingMaterial(material._key)} className="text-blue-700" />
        <IconButton icon="close" label="Usuń materiał" onClick={() => { if (window.confirm('Usunąć ten materiał?')) updateSub(sub => ({ ...sub, materialy: sub.materialy.filter(item => item._key !== material._key) })); }} className="text-red-600" />
       </div>
      </article>)}
     </div>
     <div className="relative mx-auto mt-8 w-fit">
      <div className="flex overflow-hidden rounded-lg bg-blue-700 text-white">
       <button type="button" onClick={() => addMaterial('tekst')} className="cursor-pointer px-8 py-4 text-2xl">Dodaj</button>
       <button type="button" aria-label="Wybierz rodzaj materiału" aria-expanded={addMenu} onClick={() => setAddMenu(value => !value)} className="cursor-pointer border-l border-white px-3"><Icon name="chevron" /></button>
      </div>
      {addMenu && <div className="absolute right-0 z-10 mt-2 w-52 rounded-lg border border-gray-200 bg-white p-2 shadow-lg">{[['tekst','Tekst'],['zdjecie','Obraz'],['film','Film']].map(([type, label]) => <button type="button" key={type} onClick={() => addMaterial(type)} className="block w-full cursor-pointer rounded px-3 py-2 text-left">{label}</button>)}</div>}
     </div>
    </>}
   </>}
  </main>
  </div>
 </fieldset>;
}
