export type IdentityFields = {last:string; first:string; lastAr:string; firstAr:string; cin:string; address:string}
export function readIdentity(text: string, side: 'front'|'back' = 'front', printedOrder=false):IdentityFields {
  const lines = text.normalize('NFKC').replace(/[\u200e\u200f\u0640]/g, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const labels = /^(?:nom\b|pr[ée]noms?\b|adresse\b|n[ée]\(?e?\)?\s|date\b|sexe\b|valable\b|validit[ée]\b|signature\b|[I1][A-Z<]MAR|ال[اإأ]سم|النسب|العنوان|تاريخ|مكان|الجنس|صالحة|التوقيع)/i
  const latin = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ '’-]*/
  const arabic = /^[\u0621-\u064a][\u0621-\u065f '’-]*/
  function value(label:RegExp, alphabet:RegExp) {
    for(let i=0;i<lines.length;i++) {
      const match=label.exec(lines[i]); if(!match)continue
      const rest=lines[i].slice(match.index+match[0].length).replace(/^\s*[:：-]?\s*/,'')
      const next=rest || lines[i+1] || ''
      if(labels.test(next))continue
      const candidate=next.match(alphabet)?.[0]?.trim()
      if(candidate)return candidate
    }
    return ''
  }
  const identifiers = [...new Set((text.toUpperCase().match(/\b[A-Z]{1,2}[ \t]*\d{4,8}\b/g) || []).map(s=>s.replace(/\s/g,'')))]
  const mrzLines = lines.map(line=>line.replace(/[ \t]/g,'').toUpperCase())
  const header = mrzLines.findIndex(line=>/^I[A-Z<]MAR[A-Z0-9<]{25}$/.test(line))
  const namesLine = header>=0 && /^[0-9]{6}[0-9][MFX<][0-9]{7}MAR/.test(mrzLines[header+1]||'')
    ? mrzLines[header+2]?.match(/^([A-Z]+(?:<[A-Z]+)*)<<([A-Z]+(?:<[A-Z]+)*)<*$/) : null
  // Some cards print names without labels. Only use an unambiguous pair above birth details.
  const birth=lines.findIndex(line=>/naissance|n[ée]\(?e?\)?\s+le|تاريخ الولادة|ازداد|ازدادت|\d{2}[./-]\d{2}[./-]\d{4}/i.test(line))
  const before=side==='front'&&birth>=0 ? lines.slice(0,birth) : []
  const headings=/royaume|maroc|carte|nationale|identit|المملكة|المغربية|بطاقة|وطنية|تعريف|إلكترونية|الكترونية/i
  const candidates=(pattern:RegExp)=>before.filter(line=>!headings.test(line)&&!labels.test(line)&&pattern.test(line))
  const fr=candidates(/^[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ '’-]{1,60}$/)
  const ar=candidates(/^[\u0621-\u064a][\u0621-\u065f '’-]{1,60}$/)
  const knownOrder=printedOrder||looksLikeCnieFront(text)
  let address=''
  const addressAt=lines.findIndex(line=>/^(?:adresse\b|العنوان)/i.test(line))
  if(addressAt>=0){
    const parts=[]
    const rest=lines[addressAt].replace(/^(?:adresse\b|العنوان)\s*[:：-]?\s*/i,'')
    if(rest)parts.push(rest)
    for(let i=addressAt+1;i<lines.length&&parts.length<4;i++){
      if(labels.test(lines[i])||/^(?:fils|fille|p[èe]re|m[èe]re|époux|epoux|ابن|بنت)|<<|\b[A-Z]{1,2}[ \t]*\d{4,8}\b/i.test(lines[i]))break
      parts.push(lines[i])
    }
    address=cleanPrintedAddress(parts.join(' '))
  }
  return {
    last:value(/^nom\b/i,latin)||namesLine?.[1].replace(/</g,' ')||(knownOrder&&fr.length===2?fr[1]:''),
    first:value(/^pr[ée]noms?\b/i,latin)||namesLine?.[2].replace(/</g,' ')||(knownOrder&&fr.length===2?fr[0]:''),
    lastAr:value(/(?:ال[اإأ]سم العائلي|النسب)/,arabic)||(knownOrder&&ar.length===2?ar[1]:''),
    firstAr:value(/ال[اإأ]سم الشخصي/,arabic)||(knownOrder&&ar.length===2?ar[0]:''),
    address,cin:identifiers.length===1?identifiers[0]:''
  }
}

// The DGSN specimen prints the given name on the upper row in both scripts.
export function looksLikeCnieFront(text:string){
  const t=text.normalize('NFKC')
  return /CARTE\s+NATIONA[LI]E|بطاقة\s+(?:التعريف|وطنية)|الوطنية\s+(?:للتعريف|للتعريفية)/i.test(t)
}
export function cleanPrintedName(text:string,lang:'fra'|'ara'){
  const clean=text.normalize('NFKC').replace(/[\u200e\u200f\u0640]/g,'').replace(/\s+/g,' ').trim()
  if(/royaume|maroc|nationale|identit|naissance|valable|المملك|المغرب|بطاق|وطنية|الوطن|للتعر|التعر|تعريف|رقم|الجنس|الاسم|النسب|تاريخ|ازداد|صالحة/i.test(clean))return ''
  const valid=lang==='fra'?/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ ’'-]{1,74}$/:/^[\u0621-\u064a][\u0621-\u065f ’'-]{1,74}$/
  return valid.test(clean)?clean:''
}
export function cleanPrintedAddress(text:string){
  const clean=text.normalize('NFKC').replace(/[\u200e\u200f\u0640]/g,'').replace(/\s+/g,' ').trim()
   .replace(/^(?:adresse\b|العنوان)\s*[:：-]?\s*/i,'')
  // Do not append a document number, MRZ, or sequences of degraded numeric OCR.
  const value=clean.split(/(?:<<|<\s*[A-Z<]{3}|\b[A-Z]{1,2}[ \t]*\d{4,8}\b|(?:^|[^0-9٠-٩])[0-9٠-٩]{6,}(?![0-9٠-٩])|(?:^|\s)[0-9٠-٩]{1,4}(?:\s+[0-9٠-٩]{1,4}){2,}(?=\s|$)|(?:\s|^)(?:fils de|fille de|n°\s*d[’']?[ée]tat civil|الحالة المدنية|اسم الأب|اسم الأم)\b)/i)[0].replace(/[,:;|/]+\s*$/,'').trim()
  return /[A-Za-zÀ-ÖØ-öø-ÿ\u0621-\u064a]{2}/.test(value)?value:''
}

const frontScanKeys = ['last','first','lastAr','firstAr','cin'] as const
const backScanKeys = ['address'] as const

export function fieldsFromScanSide(side:'front'|'back',raw:Partial<IdentityFields>):Partial<IdentityFields>{
  const fields:Partial<IdentityFields>={}
  for(const key of side==='front'?frontScanKeys:backScanKeys){
    const field=raw[key]?.trim()
    if(field)fields[key]=field
  }
  return fields
}

export function mergeScan<T extends {last:string;first:string;lastAr:string|null;firstAr:string|null;cin:string;address:string}>(old:T, fields:Partial<IdentityFields>, edited:Set<string>,previouslyRead:ReadonlySet<string>=new Set()):T {
  const next={...old}
  for(const key of ['last','first','lastAr','firstAr','cin','address'] as const) {
    if(edited.has(key))continue
    if(fields[key]?.trim())next[key]=fields[key]!.trim()
    else if(previouslyRead.has(key))next[key]=''
  }
  // Scanning must never silently substitute a transliteration for the printed Arabic name.
  if(next.lastAr===null)next.lastAr=''
  if(next.firstAr===null)next.firstAr=''
  return next
}
