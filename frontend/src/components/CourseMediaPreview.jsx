function embeddedVideo(source) {
 try {
  const url = new URL(source);
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase();
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) {
   const parts = url.pathname.split('/').filter(Boolean);
   const id = host === 'youtu.be' ? parts[0] : ['embed', 'shorts', 'live'].includes(parts[0]) ? parts[1] : url.searchParams.get('v');
   if (/^[a-zA-Z0-9_-]{11}$/.test(id ?? '')) return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) {
   const id = url.pathname.split('/').filter(Boolean).at(-1);
   if (/^\d+$/.test(id ?? '')) return `https://player.vimeo.com/video/${id}`;
  }
 } catch { /* A URL may still be incomplete while typing. */ }
 return null;
}

export default function CourseMediaPreview({ material }) {
 if (!/^(https?:\/\/|\/uploads\/courses\/)/i.test(material.zawartosc)) return <p className="text-gray-500">{material.rodzaj === 'film' ? 'Podaj adres URL filmu.' : 'Wybierz plik z urządzenia.'}</p>;
 if (material.rodzaj === 'zdjecie') return <img src={material.zawartosc} alt="Materiał kursu" className="mx-auto block max-h-96 max-w-full rounded object-contain" />;
 const embed = embeddedVideo(material.zawartosc);
 return <div className="space-y-3">
  {embed ? <iframe src={embed} title="Film w kursie" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen className="aspect-video w-full rounded border-0" /> : <video src={material.zawartosc} controls preload="metadata" className="max-h-96 w-full" />}
 </div>;
}
