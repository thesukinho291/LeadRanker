import * as T from 'three'
import '@fontsource-variable/archivo/index.css'
export function placa(p:T.Object3D,x:number,y:number,z:number,w:number,h:number,fundo:string,tinta:string,texto:string,sub=''){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=Math.round(512*h/w)
 const ctx=canvas.getContext('2d')!,H=canvas.height
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 function pintar(t=texto){
 ctx.clearRect(0,0,512,H);ctx.fillStyle=fundo;ctx.fillRect(0,0,512,H)
 ctx.strokeStyle=tinta;ctx.lineWidth=2;ctx.strokeRect(7,7,498,H-14)
 ctx.fillStyle=tinta;ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.save();ctx.translate(256,H*(sub?.39:.53));ctx.rotate(-.017)
 ctx.font=(texto.includes('Aurora')?'italic bold ':'850 ')+Math.floor(H*(sub?.53:.8))+'px "Archivo Variable", sans-serif'
 ctx.fillText(t,0,0,470);ctx.restore()
 ctx.font='650 '+H*.17+'px "Archivo Variable", sans-serif';ctx.fillText(sub,256,H*.8,450)
 map.needsUpdate=true}
 pintar()
 const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,toneMapped:false}))
 m.position.set(x,y,z);m.name=texto;p.add(m);m.userData.pintar=pintar;return m
}

