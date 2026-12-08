import { Layers3, Landmark, MoveUpRight } from 'lucide-react'

export function StudioBrand() {
  return <div className="studio-brand">
    <span className="studio-brand-mark"><Landmark size={21} strokeWidth={1.65} aria-hidden="true"/></span>
    <span>ANCFCC <strong>Agent Pro</strong></span>
  </div>
}

export function StudioVisual() {
  return <div className="studio-visual" aria-hidden="true">
    <div className="studio-orbit studio-orbit-outer"/>
    <div className="studio-orbit studio-orbit-inner"/>
    <span className="studio-visual-tile studio-visual-offset"/>
    <span className="studio-visual-tile studio-visual-main"><Layers3 size={78} strokeWidth={1.1}/></span>
    <span className="studio-visual-corner"><MoveUpRight size={22}/></span>
  </div>
}
