// Helpers for page templates: seeded choices, text in many scripts, and the page shell.
// Everything is a function of its seed, so the same script always writes the same bytes.

export class Rng {
  constructor(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } this.s = h >>> 0; }
  next() { this.s = (this.s + 0x6D2B79F5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  pick(xs) { return xs[Math.floor(this.next() * xs.length)]; }
  some(xs, n) { const a = [...xs], o = []; while (o.length < n && a.length) o.push(a.splice(Math.floor(this.next() * a.length), 1)[0]); return o; }
  chance(p) { return this.next() < p; }
}

const WORDS = {
  en: 'time people water system garden window bridge market history signal river paper method letter season engine teacher number village music question city morning picture country problem result service evidence mountain kitchen library winter project science island weather machine journey silver harbor compass thread orchard lantern meadow copper quiet simple early narrow bright careful ordinary open small modern local public gentle steady carry build measure follow gather explain repeat travel begin consider discover arrange'.split(' '),
  de: 'Zeit Wasser Garten Fenster Brücke Geschichte Straßenbahnhaltestelle Fluss Papier Verfahren Jahreszeit Lehrerin Dorf Musik Frage Morgen Bild Entscheidung Ergebnis Dienstleistungsgesellschaft Berg Küche Bibliothek Winter Wissenschaft Insel Wetter Maschine Reise Silber Hafen Kompass Donaudampfschifffahrt schön größer früh schmal hell sorgfältig gewöhnlich offen klein örtlich öffentlich ruhig tragen bauen messen folgen erklären reisen beginnen'.split(' '),
  fr: 'temps eau jardin fenêtre pont marché histoire rivière papier méthode lettre saison moteur professeur village musique question ville matin problème résultat service montagne cuisine bibliothèque hiver projet science île météo machine voyage argent port boussole forêt été être déjà où naïf cœur garçon simple étroit clair soigneux ordinaire ouvert petit moderne public doux porter bâtir mesurer suivre'.split(' '),
  ru: 'время люди вода система сад окно мост рынок история сигнал река бумага метод письмо сезон двигатель учитель число деревня музыка вопрос город утро картина страна задача результат служба гора кухня библиотека зима проект наука остров погода машина путь серебро гавань простой ранний узкий яркий обычный открытый малый местный тихий нести строить мерить'.split(' '),
  el: 'χρόνος άνθρωποι νερό σύστημα κήπος παράθυρο γέφυρα αγορά ιστορία σήμα ποτάμι χαρτί μέθοδος γράμμα εποχή μηχανή δάσκαλος αριθμός χωριό μουσική ερώτηση πόλη πρωί εικόνα χώρα πρόβλημα βουνό κουζίνα βιβλιοθήκη χειμώνας έργο επιστήμη νησί καιρός ταξίδι λιμάνι απλός νωρίς στενός'.split(' '),
  vi: 'thời gian người nước hệ thống vườn cửa sổ cầu chợ lịch sử tín hiệu sông giấy phương pháp thư mùa động cơ giáo viên số làng nhạc câu hỏi thành phố buổi sáng bức tranh đất vấn đề kết quả dịch vụ núi bếp thư viện'.split(' '),
  ar: 'الوقت الناس الماء النظام الحديقة النافذة الجسر السوق التاريخ الإشارة النهر الورق الطريقة الرسالة الموسم المحرك المعلم الرقم القرية الموسيقى السؤال المدينة الصباح الصورة البلد المشكلة النتيجة الخدمة الجبل المطبخ المكتبة الشتاء المشروع العلم الجزيرة الطقس الآلة الرحلة الفضة الميناء بسيط مبكر ضيق مشرق مفتوح صغير حديث هادئ'.split(' '),
  fa: 'زمان مردم آب سامانه باغ پنجره پل بازار تاریخ رودخانه کاغذ روش نامه فصل موتور معلم شماره روستا موسیقی پرسش شهر صبح تصویر کشور مسئله نتیجه خدمت کوه آشپزخانه کتابخانه زمستان پروژه دانش جزیره هوا ماشین سفر گچ چای ژرف می‌خواهم خانه‌ها'.split(' '),
  he: 'זמן אנשים מים מערכת גינה חלון גשר שוק היסטוריה אות נהר נייר שיטה מכתב עונה מנוע מורה מספר כפר מוזיקה שאלה עיר בוקר תמונה ארץ בעיה תוצאה שירות הר מטבח ספרייה חורף פרויקט מדע אי מזג מכונה מסע כסף נמל פשוט מוקדם צר בהיר פתוח קטן שקט'.split(' '),
  hi: 'समय लोग पानी प्रणाली बगीचा खिड़की पुल बाज़ार इतिहास संकेत नदी काग़ज़ विधि पत्र ऋतु इंजन शिक्षक संख्या गाँव संगीत प्रश्न शहर सुबह चित्र देश समस्या परिणाम सेवा पर्वत रसोई पुस्तकालय सर्दी परियोजना विज्ञान द्वीप मौसम यंत्र यात्रा चाँदी बंदरगाह क्षेत्र ज्ञान श्री स्त्री कृष्ण'.split(' '),
  bn: 'সময় মানুষ জল ব্যবস্থা বাগান জানালা সেতু বাজার ইতিহাস সংকেত নদী কাগজ পদ্ধতি চিঠি ঋতু ইঞ্জিন শিক্ষক সংখ্যা গ্রাম সঙ্গীত প্রশ্ন শহর সকাল ছবি দেশ সমস্যা ফলাফল সেবা পর্বত রান্নাঘর গ্রন্থাগার শীত প্রকল্প বিজ্ঞান দ্বীপ আবহাওয়া যন্ত্র যাত্রা'.split(' '),
  ta: 'நேரம் மக்கள் நீர் அமைப்பு தோட்டம் ஜன்னல் பாலம் சந்தை வரலாறு சமிக்ஞை ஆறு காகிதம் முறை கடிதம் பருவம் இயந்திரம் ஆசிரியர் எண் கிராமம் இசை கேள்வி நகரம் காலை படம் நாடு சிக்கல் முடிவு சேவை மலை சமையலறை நூலகம் குளிர்காலம்'.split(' '),
  te: 'సమయం ప్రజలు నీరు వ్యవస్థ తోట కిటికీ వంతెన మార్కెట్ చరిత్ర సంకేతం నది కాగితం పద్ధతి లేఖ ఋతువు యంత్రం ఉపాధ్యాయుడు సంఖ్య గ్రామం సంగీతం ప్రశ్న నగరం ఉదయం చిత్రం దేశం సమస్య ఫలితం సేవ పర్వతం'.split(' '),
  th: 'เวลา ผู้คน น้ำ ระบบ สวน หน้าต่าง สะพาน ตลาด ประวัติศาสตร์ สัญญาณ แม่น้ำ กระดาษ วิธีการ จดหมาย ฤดูกาล เครื่องยนต์ ครู ตัวเลข หมู่บ้าน ดนตรี คำถาม เมือง ตอนเช้า รูปภาพ ประเทศ ปัญหา ผลลัพธ์ บริการ ภูเขา ห้องครัว ห้องสมุด'.split(' '),
  zh: '时间 人们 水 系统 花园 窗户 桥梁 市场 历史 信号 河流 纸张 方法 信件 季节 引擎 老师 数字 村庄 音乐 问题 城市 早晨 图片 国家 结果 服务 山脉 厨房 图书馆 冬天 项目 科学 岛屿 天气 机器 旅程 银色 港口 指南针 简单 狭窄 明亮 仔细 普通 开放 现代 公共 安静 建造 测量 跟随 解释 旅行 开始 发现'.split(' '),
  ja: '時間 人々 水 システム 庭 窓 橋 市場 歴史 信号 川 紙 方法 手紙 季節 エンジン 先生 数字 村 音楽 質問 都市 朝 写真 国 問題 結果 サービス 山 台所 図書館 冬 プロジェクト 科学 島 天気 機械 旅 銀 港 コンパス 簡単な 早い 狭い 明るい 静かな 運ぶ 建てる 測る たどる 説明する は が を に で と も から まで'.split(' '),
  ko: '시간 사람들 물 시스템 정원 창문 다리 시장 역사 신호 강 종이 방법 편지 계절 엔진 선생님 숫자 마을 음악 질문 도시 아침 사진 나라 문제 결과 서비스 산 부엌 도서관 겨울 프로젝트 과학 섬 날씨 기계 여행 은색 항구 나침반 단순한 이른 좁은 밝은 조용한'.split(' '),
  ka: 'დრო ხალხი წყალი სისტემა ბაღი ფანჯარა ხიდი ბაზარი ისტორია სიგნალი მდინარე ქაღალდი მეთოდი წერილი სეზონი ძრავა მასწავლებელი რიცხვი სოფელი მუსიკა კითხვა ქალაქი დილა სურათი ქვეყანა'.split(' '),
  hy: 'ժամանակ մարդիկ ջուր համակարգ այգի պատուհան կամուրջ շուկա պատմություն ազդանշան գետ թուղթ մեթոդ նամակ եղանակ շարժիչ ուսուցիչ թիվ գյուղ երաժշտություն հարց քաղաք առավոտ նկար երկիր'.split(' '),
  am: 'ጊዜ ሰዎች ውሃ ስርዓት አትክልት መስኮት ድልድይ ገበያ ታሪክ ምልክት ወንዝ ወረቀት ዘዴ ደብዳቤ ወቅት ሞተር አስተማሪ ቁጥር መንደር ሙዚቃ ጥያቄ ከተማ ጠዋት ስዕል አገር'.split(' '),
  my: 'အချိန် လူများ ရေ စနစ် ဥယျာဉ် ပြတင်းပေါက် တံတား ဈေး သမိုင်း အချက်ပြ မြစ် စက္ကူ နည်းလမ်း စာ ရာသီ အင်ဂျင် ဆရာ နံပါတ် ရွာ ဂီတ မေးခွန်း မြို့ မနက် ပုံ'.split(' '),
  km: 'ពេលវេលា មនុស្ស ទឹក ប្រព័ន្ធ សួនច្បារ បង្អួច ស្ពាន ផ្សារ ប្រវត្តិសាស្ត្រ សញ្ញា ទន្លេ ក្រដាស វិធី លិខិត រដូវ ម៉ាស៊ីន គ្រូ លេខ ភូមិ តន្ត្រី សំណួរ ទីក្រុង'.split(' '),
};
const JOIN = { zh: '', ja: '', th: '' };
const STOP_ = { zh: '。', ja: '。', hi: '।', bn: '।', am: '።', my: '။', km: '។', th: ' ', ar: '.', fa: '.' };
const COMMA = { zh: '，', ja: '、', ar: '،', fa: '،', am: '፣' };
export const LANGS = Object.keys(WORDS);
export const RTL = new Set(['ar', 'fa', 'he']);
export const FONT = { zh: '"Noto Sans CJK SC"', ja: '"Noto Sans CJK JP"', ko: '"Noto Sans CJK KR"', ar: '"Noto Sans Arabic"', fa: '"Noto Naskh Arabic"', he: '"Noto Sans Hebrew"', hi: '"Noto Sans Devanagari"', bn: '"Noto Sans Bengali"', ta: '"Noto Sans Tamil"', te: '"Noto Sans Telugu"', th: '"Noto Sans Thai"', ka: '"Noto Sans Georgian"', hy: '"Noto Sans Armenian"', am: '"Noto Sans Ethiopic"', my: '"Noto Sans Myanmar"', km: '"Noto Sans Khmer"' };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function words(r, n, lang = 'en') { return Array.from({ length: n }, () => r.pick(WORDS[lang])).join(JOIN[lang] ?? ' '); }
export function title(r, lang = 'en', n = r.int(3, 7)) { return cap(words(r, n, lang)); }
export function sentence(r, lang = 'en') {
  const n = r.int(6, 16); let s = cap(words(r, Math.ceil(n / 2), lang));
  if (r.chance(0.5)) s += (COMMA[lang] ?? ',') + (JOIN[lang] ?? ' '); else s += JOIN[lang] ?? ' ';
  return s + words(r, Math.floor(n / 2) || 1, lang) + (STOP_[lang] ?? '.');
}
export function para(r, lang = 'en', n = r.int(2, 5)) { return Array.from({ length: n }, () => sentence(r, lang)).join(JOIN[lang] ?? ' '); }
export const NAMES = ['Ada Moreau', 'Kofi Mensah', 'Lin Zhao', 'Priya Nair', 'Tomás Ortega', 'Ingrid Solberg', 'Yusuf Demir', 'Mei Tanaka', 'Olu Adeyemi', 'Nora Lindqvist', 'Hassan Karimi', 'Eva Kowalska', 'Jonas Weber', 'Sara Haddad', 'Luca Ricci', 'Anh Nguyen'];
export const EMOJI = ['😀', '🎉', '🚀', '❤️', '👍🏽', '👩‍💻', '🏳️‍🌈', '🇯🇵', '🇧🇷', '🐙', '🍕', '⚡', '✅', '🔥', '📦', '🧪', '🌍', '👨‍👩‍👧‍👦', '☕', '🎨', '1️⃣', '🥑', '🦊', '⭐'];

export const PALETTES = [
  { bg: '#ffffff', fg: '#1a1a1a', mute: '#6b7280', line: '#e5e7eb', card: '#f9fafb', a: '#2563eb', b: '#dbeafe', on: '#ffffff' },
  { bg: '#0f172a', fg: '#e2e8f0', mute: '#94a3b8', line: '#334155', card: '#1e293b', a: '#38bdf8', b: '#0c4a6e', on: '#082f49' },
  { bg: '#fdf6e3', fg: '#073642', mute: '#657b83', line: '#eee8d5', card: '#fffdf5', a: '#b58900', b: '#f5e6b8', on: '#ffffff' },
  { bg: '#fafafa', fg: '#212121', mute: '#757575', line: '#e0e0e0', card: '#ffffff', a: '#e91e63', b: '#fce4ec', on: '#ffffff' },
  { bg: '#f0fdf4', fg: '#14532d', mute: '#4d7c5f', line: '#bbf7d0', card: '#ffffff', a: '#16a34a', b: '#dcfce7', on: '#ffffff' },
  { bg: '#111111', fg: '#eeeeee', mute: '#999999', line: '#333333', card: '#1b1b1b', a: '#f97316', b: '#431407', on: '#111111' },
  { bg: '#f5f3ff', fg: '#2e1065', mute: '#6d5b95', line: '#ddd6fe', card: '#ffffff', a: '#7c3aed', b: '#ede9fe', on: '#ffffff' },
];
export const STACKS = ['"Liberation Sans", Arial, sans-serif', 'Arial, Helvetica, sans-serif', 'Georgia, "Times New Roman", serif', '"Times New Roman", Times, serif', 'Lato, sans-serif', '"Noto Sans", sans-serif', '"Noto Serif", serif', '"DejaVu Sans", sans-serif', 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', 'sans-serif', 'Verdana, Geneva, sans-serif', '"Liberation Mono", monospace'];

export const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** A whole document. `head` goes after the style. */
export function doc({ title = 'Page', css = '', body = '', head = '', lang = 'en', attrs = '', dir = RTL.has(lang) ? 'rtl' : '', meta = true }) {
  return `<!DOCTYPE html>\n<html lang="${lang}"${dir ? ` dir="${dir}"` : ''}>\n<head>\n<meta charset="utf-8">\n${meta ? '<meta name="viewport" content="width=device-width, initial-scale=1">\n' : ''}<title>${e(title)}</title>\n${css ? `<style>\n${css.trim()}\n</style>\n` : ''}${head}</head>\n<body${attrs ? ' ' + attrs : ''}>\n${body.trim()}\n</body>\n</html>\n`;
}

/** Every combination of the given lists: `cross({a:[1,2], b:['x']})`. */
export function cross(o) { let out = [{}]; for (const [k, vs] of Object.entries(o)) out = out.flatMap((p) => vs.map((v) => ({ ...p, [k]: v }))); return out; }
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
export const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
/** A picture made of shapes: a data-free stand-in for a photo. */
export function art(r, w, h, p = r.pick(PALETTES)) {
  const c = () => `hsl(${r.int(0, 359)} ${r.int(40, 80)}% ${r.int(35, 75)}%)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${c()}"/>${times(r.int(3, 7), () => r.chance(0.5) ? `<circle cx="${r.int(0, w)}" cy="${r.int(0, h)}" r="${r.int(8, Math.max(9, Math.min(w, h) >> 1))}" fill="${c()}" fill-opacity=".7"/>` : `<rect x="${r.int(0, w)}" y="${r.int(0, h)}" width="${r.int(8, w)}" height="${r.int(8, h)}" fill="${c()}" fill-opacity=".6"/>`)}</svg>`;
}
