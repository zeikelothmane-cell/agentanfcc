export type Frame = {x:number;y:number;w:number;h:number}

export function cardFrame(width:number,height:number):Frame {
  const w=Math.min(width*.86,height*.76*1.586), h=w/1.586
  return {x:(width-w)/2/width,y:(height-h)/2/height,w:w/width,h:h/height}
}

export function inspectFrame(luma:Uint8Array,width:number,height:number,box:Frame,previous?:Uint8Array){
  const at=(x:number,y:number)=>luma[Math.round(y)*width+Math.round(x)]
  const x=box.x*width,y=box.y*height,w=box.w*width,h=box.h*height
  // Look for one coherent border near each guide, not unrelated text strokes
  // at different positions. Leave enough outside the border to prove it is visible.
  const edge=(vertical:boolean,side:number)=>{
    const ideal=vertical?x+w*side:y+h*side
    const far=vertical?width:height
    let best:{position:number;score:number}|undefined
    for(let p=Math.max(4,Math.round(ideal)-6);p<=Math.min(far-5,Math.round(ideal)+6);p++){
      let positive=0,negative=0,strength=0
      for(let i=0;i<12;i++){
        const along=.13+i*.74/11
        const fixed=vertical?y+h*along:x+w*along
        const delta=vertical?at(p+2,fixed)-at(p-2,fixed):at(fixed,p+2)-at(fixed,p-2)
        if(delta>=19)positive++
        if(delta<=-19)negative++
        strength+=Math.min(55,Math.abs(delta))
      }
      if(Math.max(positive,negative)<9)continue
      const score=Math.max(positive,negative)*80+strength-Math.abs(p-ideal)*9
      if(!best||score>best.score)best={position:p,score}
    }
    return best?.position
  }
  const left=edge(true,0),right=edge(true,1),top=edge(false,0),bottom=edge(false,1)
  let total=0,light=0,motion=0
  for(let j=Math.ceil(y+3);j<y+h-3;j+=2)for(let i=Math.ceil(x+3);i<x+w-3;i+=2){
    const k=j*width+i
    total++;light+=luma[k]
    if(previous)motion+=Math.abs(luma[k]-previous[k])
  }
  const bright=total>0&&light/total>=55
  let bounds:Frame|undefined
  if(bright&&left!==undefined&&right!==undefined&&top!==undefined&&bottom!==undefined){
    const ratio=(right-left)/(bottom-top)
    if(ratio>=1.43&&ratio<=1.76){
      // Preserve a small safety margin around the measured edges for rounded
      // corners, sub-pixel error and Arabic text set close to the right edge.
      const margin=1.6
      bounds={x:(left-margin)/width,y:(top-margin)/height,w:(right-left+2*margin)/width,h:(bottom-top+2*margin)/height}
    }
  }
  return {framed:!!bounds,steady:!!previous&&total>0&&motion/total<5.5,bounds}
}
