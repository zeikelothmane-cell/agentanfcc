import { Landmark } from 'lucide-react'
import planImage from './assets/plan-editorial.webp'

export function StudioBrand() {
  return <div className="studio-brand">
    <span className="studio-brand-mark"><Landmark size={21} strokeWidth={1.65} aria-hidden="true"/></span>
    <span>ANCFCC <strong>Agent Pro</strong></span>
  </div>
}

export function StudioVisual() {
  return <img className="studio-visual" src={planImage} width={1200} height={584} alt="" aria-hidden="true"/>
}
