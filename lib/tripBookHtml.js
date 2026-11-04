import { isTripDateRangeValid } from './tripDates';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function buildTripBookHtml({ trip, days, labels }) {
  const orderedDays = [...(days || [])].sort((left, right) => String(left.date || '').localeCompare(String(right.date || '')));
  const daySections = orderedDays.map((day, index) => {
    const notes = (Array.isArray(day.memos) ? day.memos : [])
      .map(memo => String(memo?.text || '').trim())
      .filter(Boolean)
      .map(note => `<p class="note">${escapeHtml(note)}</p>`).join('');
    const photos = (Array.isArray(day.bookPhotos) ? day.bookPhotos : [])
      .filter(photo => typeof photo?.base64 === 'string' && /^[A-Za-z0-9+/=]+$/.test(photo.base64))
      .map(photo => `<figure><img src="data:image/jpeg;base64,${photo.base64}" alt="${escapeHtml(labels.photoAlt(trip.city, day.date))}"></figure>`).join('');
    const videos = Array.isArray(day.videos) ? day.videos.length : 0;
    return `<section class="day"><div class="day-head"><span>${escapeHtml(labels.day(index + 1))}</span><time>${escapeHtml(day.date || '')}</time></div>${notes ? `<h2>${escapeHtml(labels.notes)}</h2>${notes}` : ''}${photos ? `<h2>${escapeHtml(labels.photos)}</h2><div class="photos">${photos}</div>` : ''}${videos ? `<p class="video-count">${escapeHtml(labels.videoCount(videos))}</p>` : ''}</section>`;
  }).join('');
  const validPlannedDates = isTripDateRangeValid(trip.plannedDate, trip.plannedEndDate);
  const firstDate = validPlannedDates && trip.plannedDate ? trip.plannedDate : orderedDays[0]?.date || '';
  const lastDate = validPlannedDates && trip.plannedEndDate ? trip.plannedEndDate : orderedDays.at(-1)?.date || '';
  const dateRange = firstDate && lastDate && firstDate !== lastDate ? `${firstDate} — ${lastDate}` : firstDate;

  return `<!doctype html><html lang="${escapeHtml(labels.language || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(labels.title(trip.city))}</title><style>
    @page{size:A4;margin:18mm 16mm}*{box-sizing:border-box}body{font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;color:#252821;font-size:11pt;line-height:1.55;margin:0}.cover{min-height:240mm;display:flex;flex-direction:column;justify-content:center;border-bottom:2px solid #9b8452;padding:18mm 8mm}.mark{font-size:12pt;color:#72836f;letter-spacing:2px}.cover h1{font-family:Georgia,serif;font-size:38pt;line-height:1.08;font-weight:500;margin:22mm 0 8mm;overflow-wrap:anywhere}.country{color:#687166;font-size:14pt}.range{margin-top:16mm;color:#8b7850}.day{page-break-before:always;break-before:page;padding-top:3mm}.day-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;border-bottom:1px solid #d8d7ce;padding-bottom:8px;margin-bottom:14px;color:#687166}.day-head span{font-size:10pt;text-transform:uppercase;letter-spacing:1px}.day-head time{font-size:11pt;color:#373b34}.day h2{font-size:10pt;text-transform:uppercase;letter-spacing:1px;color:#8b7850;margin:18px 0 8px}.note{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 10px}.photos{display:grid;grid-template-columns:1fr 1fr;gap:8px}.photos figure{margin:0;break-inside:avoid;page-break-inside:avoid}.photos img{display:block;width:100%;height:76mm;object-fit:cover;border-radius:2px}.video-count{font-size:9pt;color:#778075}.footer{margin-top:14mm;padding-top:6px;border-top:1px solid #e0dfd8;color:#8b8d83;font-size:8pt;text-align:center}
    </style></head><body><header class="cover"><div class="mark">WANDERNOTE · TRAVEL MEMORIES</div><h1>${escapeHtml(trip.emoji || '🌍')} ${escapeHtml(trip.city || labels.untitled)}</h1><div class="country">${escapeHtml(trip.country || '')}</div><div class="range">${escapeHtml(dateRange)}</div></header>${daySections}<footer class="footer">${escapeHtml(labels.footer)}</footer></body></html>`;
}
