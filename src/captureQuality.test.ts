import {expect,it} from 'vitest'
import {cardFrame,inspectFrame} from './captureQuality'

it.each([[144,246],[144,84]])('checks all four edges and stability at %i × %i', (width,height)=>{
  const box=cardFrame(width,height)
  expect((box.w*width)/(box.h*height)).toBeCloseTo(1.586)
  const data=new Uint8Array(width*height).fill(65)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(x>=box.x*width&&x<(box.x+box.w)*width&&y>=box.y*height&&y<(box.y+box.h)*height)data[y*width+x]=252
  }
  expect(inspectFrame(data,width,height,box,data)).toMatchObject({framed:true,steady:true})
  expect(inspectFrame(data,width,height,box,new Uint8Array(data.length))).toMatchObject({framed:true,steady:false})
  expect(inspectFrame(new Uint8Array(data.length).fill(180),width,height,box).framed).toBe(false)
})

it('preserves the measured right edge rather than cropping at the guide',()=>{
  const width=144,height=91, guide=cardFrame(width,height)
  const frame=new Uint8Array(width*height).fill(45)
  // A steady card displaced to the right, with its edge beyond the guide.
  for(let y=11;y<80;y++)for(let x=22;x<133;x++)frame[y*width+x]=215
  const ready=inspectFrame(frame,width,height,guide,frame)
  expect(ready.framed).toBe(true)
  expect((ready.bounds!.x+ready.bounds!.w)*width).toBeGreaterThan(132)
  for(let y=11;y<80;y++)for(let x=133;x<width;x++)frame[y*width+x]=215
  expect(inspectFrame(frame,width,height,guide,frame).framed).toBe(false)
})
