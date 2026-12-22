'use strict';
// Belediye paneli. Sunucu kuralları supabase/schema.sql "Belediye paneli" bölümünde; bu dosya yalnız gösterir.
// Anahtar herkese açık (publishable) anahtardır; yetkiyi sunucudaki panel_* işlevleri denetler.
const URL_ = 'https://umhymvjjzsauoqajzhki.supabase.co';
const KEY = 'sb_publishable_jbsDfue3TMRbnF-3ZVD16Q_7qv2D-5j';
const DEPO = 'bdg-panel-oturum';
const ORNEK = new URLSearchParams(location.search).has('ornek');

const KONU = { kaldirim: 'Yol, kaldırım ve çukur', temizlik: 'Çöp ve temizlik', su: 'Su kesintisi ve arıza',
  kanalizasyon: 'Kanalizasyon ve rögar', elektrik: 'Elektrik ve sokak lambası', park: 'Park ve yeşil alan',
  ulasim: 'Toplu taşıma ve durak', trafik: 'Trafik ışığı ve tabela', hayvan: 'Sokak hayvanları',
  cevre: 'Gürültü ve kirlilik', isgal: 'Kaldırım işgali ve kaçak yapı', diger: 'Diğer' };
const DURUM = { bekliyor: 'Yanıt bekliyor', alindi: 'Kayda alındı', islemde: 'İşlemde', cozuldu: 'Çözüldü', gorev_disi: 'Görev alanı dışı' };
const DIL = { tr: 'Türkçe', kmr: 'Kurmancî', zza: 'Zazakî', ar: 'Arapça', en: 'İngilizce', ckb: 'Soranî', hy: 'Ermenice', lzz: 'Lazca', ady: 'Adığece' };
const HATA = { bad_code: 'Kod geçersiz, kullanılmış ya da süresi dolmuş.', not_staff: 'Bu tarayıcının panel yetkisi yok. Yeni davet kodu isteyin.',
  not_found: 'Bildirim artık yayında değil; listeyi yenileyin.', too_long: 'Metin çok uzun.' };

const $ = (id) => document.getElementById(id);
// Bütün veriler metin olarak eklenir; HTML olarak yorumlanmaz.
const el = (ad, ozellik = {}, ...cocuk) => { const e = Object.assign(document.createElement(ad), ozellik); e.append(...cocuk.filter((c) => c != null)); return e; };
const tarih = (t) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const kucuk = (s) => (s ?? '').toLocaleLowerCase('tr-TR');
const durumu = (p) => p.official_state ?? 'bekliyor';

// ---- oturum ve sunucu
const oturum = () => { try { return JSON.parse(localStorage.getItem(DEPO)); } catch { return null; } };
async function auth(yol, govde) {
  const r = await fetch(`${URL_}/auth/v1/${yol}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(govde) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('auth'); e.status = r.status; throw e; }
  localStorage.setItem(DEPO, JSON.stringify({ a: j.access_token, r: j.refresh_token, son: Date.now() + j.expires_in * 1000 }));
  return j.access_token;
}
let tazele = null;
async function jeton() {
  const o = oturum();
  if (!o) return null;
  if (o.son - Date.now() > 60000) return o.a;
  tazele ??= auth('token?grant_type=refresh_token', { refresh_token: o.r }).catch((e) => {
    if (e.status === 400 || e.status === 401) localStorage.removeItem(DEPO); // oturum iptal edilmiş
    throw e;
  }).finally(() => { tazele = null; });
  return tazele;
}
async function sunucu(ad, govde = {}) {
  if (ORNEK) return ornek(ad, govde);
  const t = await jeton();
  if (!t) throw new Error('not_staff');
  const r = await fetch(`${URL_}/rest/v1/rpc/${ad}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(govde) });
  const m = await r.text();
  const j = m ? JSON.parse(m) : null;
  if (!r.ok) throw new Error(j?.message ?? 'sunucu');
  return j;
}
const hataMetni = (e) => HATA[e.message] ?? 'Sunucuya ulaşılamadı. İnternet bağlantınızı denetleyip yeniden deneyin.';

// ---- ekran
let ben = null, kayitlar = [], secili = null, sekme = 'bekliyor', kirli = false;

function bildir(m) { $('bildiri').textContent = m; $('bildiri').hidden = false; clearTimeout(bildir.z); bildir.z = setTimeout(() => { $('bildiri').hidden = true; }, 3500); }
const birak = () => !kirli || confirm('Kaydedilmemiş değişiklikler silinsin mi?');

function goster(panel) { $('panel').hidden = !panel; $('giris').hidden = panel; }

async function yukle() {
  $('hata').textContent = '';
  $('yenile').disabled = true;
  try {
    const hepsi = [];
    for (let k = 0; ; k += 500) {
      const s = await sunucu('panel_posts', { p_limit: 500, p_offset: k });
      hepsi.push(...s);
      if (s.length < 500) break;
    }
    const sayi = await sunucu('panel_stats');
    kayitlar = [...new Map(hepsi.map((p) => [p.id, p])).values()];
    const saat = sayi.median_first_response_hours;
    $('sayilar').replaceChildren(...[
      ['Yanıt bekleyen', sayi.waiting], ['Doğrulanmış, bekleyen', sayi.verified_waiting, 'onemli'], ['Üzerinde çalışılan', sayi.active],
      ['Çözülen', sayi.resolved], ['Ortanca ilk yanıt', saat == null ? '–' : saat < 48 ? `${Math.round(saat)} saat` : `${Math.round(saat / 24)} gün`],
    ].map(([a, d, c]) => el('div', { className: c ?? '' }, el('dt', { textContent: a }), el('dd', { textContent: d }))));
    const eski = $('konu').value, var_ = [...new Set(kayitlar.map((p) => p.category))];
    $('konu').replaceChildren(el('option', { value: '', textContent: 'Bütün konular' }), ...var_.map((c) => el('option', { value: c, textContent: KONU[c] ?? 'Diğer' })));
    $('konu').value = var_.includes(eski) ? eski : '';
    secili = kayitlar.find((p) => p.id === secili?.id) ?? null;
    listele();
    ayrinti();
  } catch (e) {
    if (e.message === 'not_staff') { ben = null; goster(false); $('girisHata').textContent = HATA.not_staff; } else $('hata').textContent = hataMetni(e);
  } finally { $('yenile').disabled = false; }
}

function suzulen() {
  const q = kucuk($('ara').value.trim()), konu = $('konu').value, sira = $('sira').value;
  return kayitlar
    .filter((p) => (sekme === 'hepsi' || (sekme === 'calisilan' ? ['alindi', 'islemde'].includes(durumu(p)) : durumu(p) === sekme))
      && (!konu || p.category === konu)
      && (!q || kucuk([p.title, p.body, p.address, p.ilce, p.official_ref, p.official_unit, KONU[p.category]].join(' ')).includes(q)))
    .sort((a, b) => (sira === 'dogru' && b.confirm_count - a.confirm_count) || (sira === 'eski' ? 1 : -1) * (new Date(a.created_at) - new Date(b.created_at)));
}

function listele() {
  $('sekmeler').replaceChildren(...[['bekliyor', 'Bekleyen'], ['calisilan', 'Çalışılan'], ['cozuldu', 'Çözülen'], ['gorev_disi', 'Görev dışı'], ['hepsi', 'Hepsi']]
    .map(([k, a]) => { const b = el('button', { type: 'button', textContent: a, onclick: () => { sekme = k; listele(); } }); b.setAttribute('aria-pressed', sekme === k); return b; }));
  const s = suzulen();
  $('liste').replaceChildren(...(s.length ? s.map((p) => {
    const b = el('button', { type: 'button', onclick: () => { if (p !== secili && !birak()) return; secili = p; listele(); ayrinti(true); } },
      el('span', { className: 'ust' }, el('span', { textContent: KONU[p.category] ?? 'Diğer' }), el('span', { className: `etiket ${durumu(p)}`, textContent: DURUM[durumu(p)] })),
      el('b', { textContent: p.title }),
      el('span', { textContent: `${p.confirm_count} kişi gördü · ${p.ilce ?? p.il} · ${new Date(p.created_at).toLocaleDateString('tr-TR')}` }));
    b.setAttribute('aria-current', p === secili);
    return el('li', {}, b);
  }) : [el('li', { className: 'bos', textContent: kayitlar.length ? 'Bu süzgeçle bildirim yok.' : 'Kurumunuza henüz bildirim yapılmadı.' })]));
}

function kapat() { if (!birak()) return; kirli = false; document.body.classList.remove('acik'); secili = null; listele(); ayrinti(); }

async function ayrinti(ac = false) {
  kirli = false;
  const kutu = $('ayrinti'), p = secili;
  if (!p) { document.body.classList.remove('acik'); kutu.replaceChildren(el('p', { className: 'kucuk', textContent: 'Ayrıntı ve yanıt için listeden bir bildirim seçin.' })); return; }
  if (ac) document.body.classList.add('acik');
  const alan = (ad, e, sinif = '') => el('label', { className: sinif, htmlFor: e.id }, ad, e);
  const durum = el('select', { id: 'fDurum' }, ...Object.entries(DURUM).filter(([k]) => k !== 'bekliyor').map(([k, a]) => el('option', { value: k, textContent: a })));
  durum.value = p.official_state ?? 'alindi';
  const birim = el('input', { id: 'fBirim', maxLength: 80, value: p.official_unit ?? '', placeholder: 'Örn. Fen İşleri' });
  const no = el('input', { id: 'fNo', maxLength: 40, value: p.official_ref ?? '' });
  const yanit = el('textarea', { id: 'fYanit', maxLength: 1000, value: p.institution_reply ?? '' });
  const not = el('textarea', { id: 'fNot', maxLength: 500 });
  const kaydet = el('button', { className: 'ana', textContent: 'Kaydet ve yayımla' });
  const hata = el('p', { className: 'hata tam' }); hata.setAttribute('role', 'alert');
  const form = el('form', { id: 'isForm', oninput: () => { kirli = true; }, onsubmit: async (o) => {
    o.preventDefault();
    if (['cozuldu', 'gorev_disi'].includes(durum.value) && !yanit.value.trim()) { hata.textContent = 'Bu durum için vatandaşa kısa bir yanıt yazın.'; yanit.focus(); return; }
    kaydet.disabled = true; hata.textContent = '';
    try {
      await sunucu('panel_update', { p_post_id: p.id, p_state: durum.value, p_unit: birim.value, p_ref: no.value, p_reply: yanit.value, p_note: not.value });
      kirli = false; bildir('Kaydedildi. Vatandaş yeni durumu görebilir.'); await yukle();
    } catch (e) { hata.textContent = hataMetni(e); kaydet.disabled = false; }
  } },
    alan('Durum', durum), alan('Birim (kurum içi)', birim), alan('Beyaz Masa kayıt no (herkese açık)', no, 'tam'),
    alan('Vatandaşa yanıt (herkese açık)', yanit, 'tam'), alan('Not (yalnız kurum görür)', not, 'tam'), hata, kaydet);
  const gecmis = el('ol', { id: 'gecmis' });
  const konumVar = p.lat != null && p.lng != null;
  kutu.replaceChildren(...[
    el('button', { type: 'button', className: 'kapat', textContent: 'Listeye dön', onclick: kapat }),
    el('h2', { textContent: p.title }),
    el('p', { className: 'kucuk', textContent: `${p.kind === 'oneri' ? 'Öneri' : 'Şikayet'} · ${KONU[p.category] ?? 'Diğer'} · ${tarih(p.created_at)}${p.lang !== 'tr' ? ` · ${DIL[p.lang] ?? p.lang}` : ''}` }),
    el('p', { className: 'metin', textContent: p.body }),
    el('div', { className: 'fotolar' }, ...(p.photo_paths ?? []).map((f, i) => {
      const u = `${URL_}/storage/v1/object/public/photos/${f.split('/').map(encodeURIComponent).join('/')}`;
      return el('a', { href: u, target: '_blank', rel: 'noopener' }, el('img', { src: u, alt: `Fotoğraf ${i + 1}`, loading: 'lazy' }));
    })),
    el('p', {}, el('b', { textContent: 'Yer: ' }), [p.address, p.ilce, p.il].filter(Boolean).join(', '), konumVar ? ' ' : null,
      konumVar ? el('a', { href: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`, target: '_blank', rel: 'noopener', textContent: 'Haritada aç' }) : null),
    el('p', {}, el('b', { textContent: 'Vatandaşlar: ' }), `${p.confirm_count} kişi “ben de gördüm”, ${p.resolve_count} kişi “çözüldü” dedi.`),
    form, el('h3', { textContent: 'İşlem geçmişi' }), gecmis]);
  if (ac) kutu.scrollTop = 0;
  try {
    const g = await sunucu('panel_history', { p_post_id: p.id });
    gecmis.replaceChildren(...(g.length ? g.map((x) => el('li', {}, el('b', { textContent: DURUM[x.state] ?? x.state }), ` · ${x.label} · ${tarih(x.created_at)}`,
      ...[x.unit && `Birim: ${x.unit}`, x.ref_no && `Kayıt no: ${x.ref_no}`, x.reply && `Yanıt: ${x.reply}`, x.note && `Not: ${x.note}`].filter(Boolean).flatMap((m) => [el('br'), m])))
      : [el('li', { textContent: 'Henüz işlem yapılmadı.' })]));
  } catch { gecmis.replaceChildren(el('li', { textContent: 'Geçmiş yüklenemedi.' })); }
}

// Excel'in Türkçe sürümü noktalı virgül bekler; baştaki = + - @ formül sayılmasın diye tırnaklanır.
function excel() {
  const hucre = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const satirlar = [['Bildirim no', 'Tarih', 'Tür', 'Konu', 'Başlık', 'Açıklama', 'İl', 'İlçe', 'Adres', 'Enlem', 'Boylam', 'Ben de gördüm', 'Vatandaş: çözüldü', 'Resmî durum', 'Birim', 'Kayıt no', 'Yanıt', 'Son işlem'],
    ...suzulen().map((p) => [p.id, tarih(p.created_at), p.kind === 'oneri' ? 'Öneri' : 'Şikayet', KONU[p.category] ?? 'Diğer', p.title, p.body, p.il, p.ilce, p.address, p.lat, p.lng,
      p.confirm_count, p.resolve_count, DURUM[durumu(p)], p.official_unit, p.official_ref, p.institution_reply, p.official_at ? tarih(p.official_at) : ''])];
  const u = window.URL.createObjectURL(new Blob(['\ufeff' + satirlar.map((s) => s.map(hucre).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const d = new Date(), iki = (n) => String(n).padStart(2, '0');
  el('a', { href: u, download: `ben-de-gordum-${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}.csv` }).click();
  setTimeout(() => window.URL.revokeObjectURL(u), 5000);
}

// ---- örnek veri (?ornek): hiçbir şey sunucuya gitmez
const once = (saat) => new Date(Date.now() - saat * 36e5).toISOString();
const ORNEKLER = !ORNEK ? [] : [
  ['kaldirim', 'Okul önünde derin çukur', 'Okul çıkışında araçlar çukura giriyor, çocuklar yola iniyor.', 'Örnek Cad. 12', 14, 0, 30],
  ['elektrik', 'Üç sokak lambası yanmıyor', 'Akşam sokak tamamen karanlık kalıyor.', 'Deneme Sok. 4', 8, 0, 52],
  ['temizlik', 'Konteyner taşmış', 'Çöpler iki gündür kaldırıma yayılıyor.', 'Örnek Cad. 48', 5, 0, 20],
  ['park', 'Salıncağın zinciri kopuk', 'Çocuk parkındaki salıncak tehlikeli durumda.', 'Deneme Parkı', 2, 0, 9],
  ['isgal', 'Kaldırım kapatılmış', 'Tekerlekli sandalye ve bebek arabası geçemiyor.', 'Örnek Cad. 3', 4, 0, 75, 'islemde', 'Zabıta', 'BM-1042', 'Ekiplerimiz bugün yerinde inceleme yapacak.'],
  ['trafik', 'Dur tabelası devrilmiş', 'Kavşakta öncelik belli olmuyor.', 'Deneme Kavşağı', 6, 1, 100, 'alindi', 'Fen İşleri', 'BM-1031', ''],
  ['kaldirim', 'Kırık kaldırım taşları', 'Yaşlılar düşüyor, taşlar yerinden oynamış.', 'Deneme Sok. 19', 11, 5, 240, 'cozuldu', 'Fen İşleri', 'BM-0987', 'Kaldırım onarıldı. Bildiriminiz için teşekkür ederiz.'],
  ['su', 'Şebeke suyu akmıyor', 'Sabahtan beri mahallede su yok.', 'Örnek Mah.', 3, 0, 130, 'gorev_disi', 'Beyaz Masa', '', 'Su arızaları su ve kanalizasyon idaresinin görev alanındadır.'],
].map(([category, title, body, address, confirm_count, resolve_count, saat, official_state = null, official_unit = null, official_ref = null, institution_reply = null], i) => ({
  id: `ornek-${i + 1}`, kind: 'sikayet', category, title, body, il: 'Örnek İl', ilce: 'Örnek İlçe', address, lat: null, lng: null, photo_paths: [], confirm_count, resolve_count,
  status: 'yeni', lang: 'tr', created_at: once(saat), official_state, official_unit, official_ref, institution_reply, official_at: official_state ? once(saat - 6) : null,
  gecmis: official_state ? [{ label: 'Beyaz Masa', state: official_state, unit: official_unit, ref_no: official_ref, reply: institution_reply, note: null, created_at: once(saat - 6) }] : [] }));
function ornek(ad, g) {
  const p = ORNEKLER.find((x) => x.id === g.p_post_id), say = (f) => ORNEKLER.filter(f).length;
  if (ad === 'panel_me') return { institution_name: 'Örnek İlçe Belediyesi', il: 'Örnek İl', label: 'Beyaz Masa' };
  if (ad === 'panel_posts') return ORNEKLER.map((x) => ({ ...x }));
  if (ad === 'panel_history') return p.gecmis;
  if (ad === 'panel_stats') return { waiting: say((x) => !x.official_state), verified_waiting: say((x) => !x.official_state && x.confirm_count >= 3),
    active: say((x) => ['alindi', 'islemde'].includes(x.official_state)), resolved: say((x) => x.official_state === 'cozuldu'), median_first_response_hours: 6 };
  Object.assign(p, { official_state: g.p_state, official_unit: g.p_unit, official_ref: g.p_ref, institution_reply: g.p_reply, official_at: once(0) });
  p.gecmis.unshift({ label: 'Beyaz Masa', state: g.p_state, unit: g.p_unit, ref_no: g.p_ref, reply: g.p_reply, note: g.p_note, created_at: once(0) });
  return null;
}

// ---- başlangıç
function ac() {
  goster(true);
  $('ornekSerit').hidden = !ORNEK;
  $('cikis').hidden = ORNEK;
  $('kurum').textContent = ben.institution_name;
  $('yetkili').textContent = `${ben.label} · ${ben.il}`;
  return yukle();
}
$('girisForm').onsubmit = async (o) => {
  o.preventDefault();
  $('girisDugme').disabled = true; $('girisHata').textContent = '';
  try {
    if (!(await jeton().catch(() => null))) await auth('signup', {}); // adsız oturum; yetki davet koduyla gelir
    ben = await sunucu('panel_redeem', { p_code: $('kod').value });
    $('kod').value = '';
    await ac();
  } catch (e) { $('girisHata').textContent = hataMetni(e); } finally { $('girisDugme').disabled = false; }
};
$('cikis').onclick = async () => {
  if (!confirm('Çıkış yapınca bu tarayıcıda yeniden girmek için yeni davet kodu gerekir. Çıkılsın mı?')) return;
  const t = await jeton().catch(() => null);
  if (t) await fetch(`${URL_}/auth/v1/logout`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}` } }).catch(() => {});
  localStorage.removeItem(DEPO);
  kirli = false;
  location.reload();
};
$('yenile').onclick = () => { if (birak()) yukle(); };
$('excel').onclick = excel;
$('ara').oninput = $('konu').onchange = $('sira').onchange = listele;
addEventListener('beforeunload', (o) => { if (kirli) o.preventDefault(); });
(async () => {
  try {
    if (ORNEK || oturum()) ben = await sunucu('panel_me');
  } catch (e) { $('girisHata').textContent = oturum() ? hataMetni(e) : ''; }
  if (ben) ac(); else goster(false);
})();
