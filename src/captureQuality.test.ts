import {expect,it} from 'vitest'
import {cardFrame,inspectFrame} from './captureQuality'

it.each([[144,246],[144,84]])('checks all four edges and stability at %i × %i', (width,height)=>{
  const box=cardFrame(width,height)
  expect((box.w*width)/(box.h*height)).toBeCloseTo(1.586)
  const data=new Uint8Array(width*height).fill(65)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(x>=box.x*width&&x<(box.x+box.w)*width&&y>=box.y*height&&y<(box.y+box.h)*height)data[y*width+x]=252
  }
  expect(inspectFrame(data,width,height,box,data)).toEqual({framed:true,steady:true})
  expect(inspectFrame(data,width,height,box,new Uint8Array(data.length))).toEqual({framed:true,steady:false})
  expect(inspectFrame(new Uint8Array(data.length).fill(180),width,height,box).framed).toBe(false)
})
