// From repo root: blood build jsprobe.main -o out/jsprobe
// node pkg/unorm/intl-diff.cjs [constructor ...] > out/intl.tsv
const fs=require("fs"),path=require("path"),os=require("os"),cp=require("child_process")
const chrome=process.env.CHROME
const locales=chrome?["en-US"]:"en-US en-GB de fr es it pt-BR nl sv da nb fi pl cs tr ru uk el he ar fa hi bn th vi id ja ko zh-CN zh-TW en-IN en-CA en-AU fr-CA es-MX pt-PT de-CH ro hu ca ar-EG sr sr-Latn fil ms".split(" ")
const j=JSON.stringify
let seed=0
function rand(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296 }
const pick=a=>a[Math.floor(rand()*a.length)]
const word=s=>pick(s.split(' '))
const width=()=>word("long short narrow")
const style=()=>word("full long medium short")
const num=()=>word("numeric 2-digit")
function quantity(){
  const n=Math.floor(rand()*500)
  return pick([0,1,-1,-0,2,3,5,11,21,n,-n/10,n/100,n*10,n*100000,rand()*1e8,(rand()-.5)*10])
}
function sample(k,i,l) {
  const ctor="new Intl."+k+"("+j(l)
  const call=(o,m,...args)=>ctor+","+j(o)+")."+m+"("+args.map(x=>Object.is(x,-0)?"-0":j(x)).join(",")+")"
  const method=()=>rand()<0.15?"formatToParts":"format"
  if(k==="NumberFormat"){
    const style=word("decimal decimal currency currency unit percent")
    const o={style}
    if(style==="currency"){o.currency=word("EUR USD GBP JPY INR CAD CNY CHF KRW BRL");o.currencyDisplay=word("symbol code narrowSymbol")}
    if(style==="unit"){o.unit=pick(Intl.supportedValuesOf("unit"));o.unitDisplay=width()}
    if(rand()<.35)o.notation=word("compact scientific engineering")
    if(rand()<.25)o.signDisplay=word("always exceptZero never negative")
    if(rand()<.2)o.useGrouping=pick([false,true,"min2"])
    if(rand()<.3){o.maximumFractionDigits=i%5;o.roundingMode=word("trunc ceil halfEven floor halfExpand")}
    else if(rand()<.2)o.maximumSignificantDigits=1+i%6
    if(i%23===0)return call(o,"formatRange",quantity(),quantity())
    return call(o,method(),pick([quantity(),(rand()-.5)*1e7,rand()*20]))
  }
  if(k==="PluralRules"){
    const o={type:word("cardinal ordinal")}
    if(rand()<.2)o.minimumFractionDigits=1
    if(rand()<.2)o.maximumSignificantDigits=1+i%5
    return call(o,"select",pick([quantity(),Math.floor(rand()*2000)]))
  }
  if(k==="ListFormat"){
    return call({type:word("unit conjunction disjunction"),style:width()},method(),Array.from({length:i%8},()=>word("Berlin 中国 Paris Vienna Αθήνα Cairo Sydney Lahore")))
  }
  if(k==="DateTimeFormat"){
    const o={timeZone:word("UTC UTC UTC Europe/London America/New_York America/Los_Angeles Asia/Tokyo Asia/Kolkata Europe/Paris Australia/Sydney")}
    if(i%4===0)o.hour12=rand()>.5
    if(i%5===0)o.hourCycle=word("h11 h12 h23 h24")
    switch(i%10){
      case 0:o.dateStyle=style();break
      case 1:o.timeStyle=style();break
      case 2:o.dateStyle=style();o.timeStyle=style();break
      case 3:case 4:o.month=pick([num(),width()]);o.day=num();if(i%3)o.year=num();if(i%2)o.weekday=width();break
      case 5:case 6:o.hour=num();o.minute=num();if(i%3)o.second=num();if(i%2)o.timeZoneName=word("long short shortGeneric shortOffset longGeneric longOffset");break
      case 7:o.hour=num();o.minute=num();o.second=num();o.fractionalSecondDigits=1+i%3;break
      case 8:o.year=num();o.month=width();o.day=num();o.hour=num();o.minute=num();break
    }
    const t=Date.UTC(1970+i%68,i%12,1+i%27,i%24,i%60,i%57,i)
    if(i%23===0)return call(o,"formatRange",t,t+pick([3600000,86400000,1e10]))
    if(i%19===0)return call(o,"resolvedOptions")
    return call(o,method(),t)
  }
  if(k==="Locale"){
    const o={}
    if(i%2)o.numeric=i%4===1
    if(i%3)o.hourCycle=word("h11 h12 h23 h24")
    if(i%5)o.calendar=word("buddhist gregory japanese hebrew")
    if(i%7)o.numberingSystem=word("latn arab thai deva")
    if(i%9===0)o.region=word("US JP GB AU IN")
    return call(o,word("toString maximize minimize"))+".toString()"
  }
  if(k==="RelativeTimeFormat"){
    const o={numeric:word("always auto"),style:width()}
    return call(o,method(),quantity(),word("year month quarter week day hour minute second")+(i%2?"s":""))
  }
  if(k==="DurationFormat"){
    const o={style:word("long digital narrow short")}
    if(i%3===0&&o.style==="digital")o.fractionalDigits=i%7
    const duration={}
    for(const key of ["years","months","weeks","days","hours","minutes","seconds","milliseconds"])if(rand()>.4)duration[key]=Math.floor(rand()*10)
    if(!Object.keys(duration).length)duration.seconds=0
    return call(o,method(),duration)
  }
  if(k==="DisplayNames"){
    const codes={language:"es ar zh ja en de ru fr en-US en-GB pt-BR hi sw zh-CN",region:"US DE CN NZ UK CA IN BR KR PH EU GB IL JP",script:"Latn Arab Cyrl Hant Hans Hebr Grek Deva",currency:"USD EUR INR CNY CAD JPY KRW AUD GBP MXN",calendar:"gregory buddhist japanese persian iso8601",dateTimeField:"weekday day month era year second dayPeriod"}
    const type=pick(Object.keys(codes))
    return call({style:width(),type},"of",word(codes[type]))
  }
  if(k==="Collator"){
    const o={numeric:rand()>.5,ignorePunctuation:rand()>.7,sensitivity:word("base accent variant case"),caseFirst:word("upper lower false")}
    const pairs=[["a","A"],["Å","z"],["ä","ae"],["o","ö"],["a","á"],["ß","ss"],["ø","O"],["2","10"],["A","a-"],["é","é"],["e","E"],["ñ","n"],["ı","I"],["東京","大阪"],["Α","a"],["Е","G"],["Æ","ae"],["i","İ"]]
    const strings="zoo öde äther álgebra Æsir garçon l'été i I İ a02 a2 a10 í apple Åke Анна Рим école 最高 中文 東京 서울 Ελληνικά 9 100 ! + ß Æ"
    const prefix=word("a test Á Áb")
    const pair=i%2?pick(pairs):[word(strings),word(strings)]
    return call(o,"compare",prefix+pair[0],prefix+pair[1])
  }
  if(k==="Segmenter"){
    const granularity=word("grapheme word sentence")
    const tokens=["can’t","á","Å","1,234.5","💻","中文","私は","👩‍👩‍👦","नमस्ते","क्","🇳🇱","👩🏼‍🚀","한국어","אב","🐱","👍","hello","foo.bar","123"," ","\n","\r\n","...","?","!","。","ไทย","é","'","-","Hi! ","3.14 "]
    const s=Array.from({length:1+i%8},()=>pick(tokens)).join("")
    const expr=call({granularity},"segment",s)
    return i%2?"[..."+expr+"]":expr+".containing("+Math.floor(rand()*s.length)+")"
  }
  throw Error(k)
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"intl-"))
function compare(k) {
  let totals=0,errs=0,examples=[]
  const cases=Number(process.env.COUNT||512)
  for(const l of locales){
    seed=12345
    let ok=0
    const rows=[], batches=[]
    for(let i=0;i<cases;i+=64){
      const exprs=Array.from({length:Math.min(64,cases-i)},(_,q)=>sample(k,i+q,l))
      const file=path.join(dir,''+i)
      fs.writeFileSync(file,"JSON.stringify(["+exprs.join(",\n")+"])")
      batches.push(exprs)
      rows.push(file+"\teval\t\t\tsync")
    }
    fs.writeFileSync(path.join(dir,'cases'),rows.join("\n"))
    const r=cp.spawnSync("out/jsprobe",[path.join(dir,'cases')],{encoding:"utf8",timeout:30000,maxBuffer:16000000})
    let reference
    if(chrome){
      const file=path.join(dir,'ref.html')
      fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><body><script>document.body.textContent=JSON.stringify(['+batches.flat().join(",")+'])</script>')
      const raw=cp.execFileSync(chrome,["--headless","--no-sandbox","--disable-gpu","--disable-background-networking","--user-data-dir="+dir+"/profile","--dump-dom","file://"+file],{encoding:"utf8",timeout:30000,maxBuffer:16000000,stdio:["ignore","pipe","ignore"]})
      reference=JSON.parse(raw.split("<body>")[1].split("</body>")[0].replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&nbsp;"," ").replaceAll("&amp;","&"))
    }
    const lines=(r.stdout||"").trim().split("\n")
    for(const [i,batch] of batches.entries()){
      const result=lines[i]?JSON.parse(lines[i].split("\t")[1]):"probe exit "+r.status
      const got=result.startsWith("result: ")?JSON.parse(result.slice(8)):[]
      for(const [m,expr] of batch.entries()){
        const want=reference?reference[i*64+m]:eval(expr)
        if(j(want)===j(got[m]))ok++
        else if(examples.length<10000) examples.push([expr,want,got.length?got[m]:result])
      }
    }
    console.log([k,l,ok,cases,(100*ok/cases).toFixed(2)].join("\t"))
    totals+=cases;errs+=cases-ok
  }
  fs.writeFileSync(chrome?"out/chrome-"+k+".json":"out/intl-"+k+".json",j(examples))
  console.error(k,totals-errs,totals,((totals-errs)/totals*100).toFixed(2)+"%")
}
try{for(const k of process.argv.slice(2))compare(k)}finally{fs.rmSync(dir,{recursive:true,force:true})}
