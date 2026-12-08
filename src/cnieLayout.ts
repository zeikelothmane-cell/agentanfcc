type PositionedName={value:string;y:number;confidence:number}

// The Arabic and Latin lines are not always level with each other in a hand-held
// photo. Match by vertical centre, never by the number of successful OCR lines.
export function placeLatinNames(
 lines:PositionedName[], anchors:{first?:number;last?:number},
):{first?:string;last?:string}{
 const firstY=anchors.first===undefined?.26:anchors.first+.027
 const lastY=anchors.last===undefined?(anchors.first===undefined?.37:firstY+.107):anchors.last+.027
 const expectedFirst=anchors.first===undefined&&anchors.last!==undefined?lastY-.107:firstY
 const unique=lines.filter((line,i)=>lines.findIndex(l=>l.value===line.value&&Math.abs(l.y-line.y)<.035)===i)
 const distance=(line:PositionedName,y:number)=>Math.abs(line.y-y)
 function best(y:number,other:number){
  return unique.filter(l=>distance(l,y)<=.063&&distance(l,y)+.014<distance(l,other))
   .sort((a,b)=>distance(a,y)-distance(b,y)||(b.confidence-a.confidence))[0]
 }
 const first=best(expectedFirst,lastY),last=best(lastY,expectedFirst)
 if(first&&last&&first.y>=last.y)return {}
 if(!(first&&last)&&(anchors.first===undefined||anchors.last===undefined))return {}
 return {...(first?{first:first.value}:{}),...(last?{last:last.value}:{})}
}
