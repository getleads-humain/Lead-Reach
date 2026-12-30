// Unicode source plus its independently encoded bytes (Python str.encode;
// mac_roman, mac_cyrillic, cp874, iso8859-8 for the corresponding aliases).
const samples = [
  ['UTF-8','☕東京','e29895e69db1e4baac'],
  ['IBM866','Москва','8caee1aaa2a0'],
  ['ISO-8859-2','Łódź','a3f364bc'],
  ['ISO-8859-3','Ħal','a1616c'],
  ['ISO-8859-4','Rīga','52ef6761'],
  ['ISO-8859-5','Минск','bcd8dde1da'],
  ['ISO-8859-6','سلام','d3e4c7e5'],
  ['ISO-8859-7','Αθήνα','c1e8deede1'],
  ['ISO-8859-8','שלום','f9ece5ed'],
  ['ISO-8859-8-I','עולם','f2e5eced'],
  ['ISO-8859-10','Ísland','cd736c616e64'],
  ['ISO-8859-13','Klaipėda','4b6c616970eb6461'],
  ['ISO-8859-14','Ŵyl','d0796c'],
  ['ISO-8859-15','€uro','a475726f'],
  ['ISO-8859-16','Șir','aa6972'],
  ['KOI8-R','Россия','f2cfd3d3c9d1'],
  ['KOI8-U','Київ','ebc9a7d7'],
  ['macintosh','Montréal','4d6f6e74728e616c'],
  ['windows-874','ไทย','e4b7c2'],
  ['windows-1250','Český','c865736bfd'],
  ['windows-1251','София','d1eef4e8ff'],
  ['windows-1252','10€','313080'],
  ['windows-1253','Αθήνα','c1e8deede1'],
  ['windows-1254','İstanbul','dd7374616e62756c'],
  ['windows-1255','שלום','f9ece5ed'],
  ['windows-1256','دبي','cfc8ed'],
  ['windows-1257','Rīga','52ee6761'],
  ['windows-1258','Đô','d0f4'],
  ['x-mac-cyrillic','Одеса','8ee4e5f1e0'],
  ['GBK','北京','b1b1bea9'],
  ['gb18030','北京😀','b1b1bea99439fc36'],
  ['Big5','臺灣','bb4fc657'],
  ['EUC-JP','日本','c6fccbdc'],
  ['ISO-2022-JP','大阪','1b244242673a651b2842'],
  ['Shift_JIS','東京','938c8b9e'],
  ['EUC-KR','서울','bcadbfef'],
  ['UTF-16BE','東京🌊','67714eacd83cdf0a'],
  ['UTF-16LE','雪山🌷','ea96715c3cd837df'],
  ['ISO-8859-1','café','636166e9'],
  ['x-user-defined','\uf780\uf7ff','80ff']
];

export function encodings({site,add,api}) {
  for (const [label,text,hex] of samples) {
    function markup(s) {
      if (label==='UTF-16BE') return Buffer.from(s,'utf16le').swap16();
      return Buffer.from(s,label==='UTF-16LE'?'utf16le':'ascii');
    }
    const bytes = Buffer.concat([markup('<h1>'),Buffer.from(hex,'hex'),markup('</h1>')]);
    for (const wire of ['plain','chunked','gzip','br','deflate','h2']) {
      const id = 'charset/'+label+'/'+wire;
      const url = site.page('/'+id,bytes,'text/html; charset='+label,wire);
      for (const [op,options,want] of [
        ['text',{},text],
        ['markdown',{},'# '+text+'\n'],
        ['extract',{spec:{heading:'h1'}},{heading:text}],
        ['html',{selector:'h1'},'<h1>'+text+'</h1>'],
        ['evaluate',{script:'document.querySelector("h1").textContent'},text]
      ]) add(id+'/'+op,()=>api(op,{url,...options,...(wire==='h2'?{insecure:true}:{})},want));
    }
  }
}
