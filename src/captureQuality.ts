export type Frame = {x:number;y:number;w:number;h:number}

// Coordinates shared by the on-screen guide, the quality check and the crop.
export function cardFrame(width:number,height:number):Frame {
  const w=Math.min(width*.86,height*.76*1.586), h=w/1.586
  return {x:(width-w)/2/width,y:(height-h)/2/height,w:w/width,h:h/height}
}

export function inspectFrame(luma:Uint8Array,width:number,height:number,box:Frame,previous?:Uint8Array){
  const at=(x:number,y:number)=>luma[Math.round(y)*width+Math.round(x)]
  const x=box.x*width,y=box.y*height,w=box.w*width,h=box.h*height
  // Require a broadly visible edge on each side, not just a sharp background.
  const edge=(vertical:boolean,side:number)=>{
    let hits=0
    for(let i=1;i<=12;i++){
      const along=.15+i*.7/13
      const end=vertical?x+w*side:y+h*side
      const fixed=vertical?y+h*along:x+w*along
      let contrast=0
      for(let d=-4;d<=4;d++){
        const p=end+d
        contrast=Math.max(contrast,Math.abs(vertical?at(p-2,fixed)-at(p+2,fixed):at(fixed,p-2)-at(fixed,p+2)))
      }
      if(contrast>=22)hits++
    }
    return hits>=9
  }
  let total=0,light=0,motion=0
  for(let j=Math.ceil(y+3);j<y+h-3;j+=2)for(let i=Math.ceil(x+3);i<x+w-3;i+=2){
    const k=j*width+i
    total++;light+=luma[k]
    if(previous)motion+=Math.abs(luma[k]-previous[k])
  }
  const bright=total>0&&light/total>=55&&light/total<=246
  return {framed:bright&&[0,1].every(side=>edge(true,side)&&edge(false,side)),steady:!!previous&&total>0&&motion/total<5.5}
}
