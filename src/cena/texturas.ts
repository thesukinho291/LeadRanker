import * as T from 'three'
import '@fontsource-variable/archivo/wdth.css'

export function placa(p:T.Object3D, x:number, y:number, z:number, w:number, h:number, fundo:string, tinta:string, texto:string, sub=''){
  const canvas=document.createElement('canvas')
  // Letreiro grande ocupa quase meia tela: ganha o dobro de pontos. As contas seguem em 512.
  const fino=w>2?2:1, H=Math.round(512*h/w)
  canvas.width=512*fino
  canvas.height=H*fino
  const ctx=canvas.getContext('2d')!
  ctx.scale(fino, fino)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=16
  function pintar(t=texto){
    ctx.clearRect(0, 0, 512, H)
    if(/^\d+$/.test(texto)){
      ctx.fillStyle=fundo
      ctx.beginPath()
      ctx.roundRect(0, 0, 512, H, 36)
      ctx.fill()
      ctx.strokeStyle='#754921'
      ctx.lineWidth=7
      ctx.beginPath()
      ctx.roundRect(13, 13, 486, H-26, 26)
      ctx.stroke()
      ctx.fillStyle='#fff1b8'
      for(let j=0;j<48;j++)ctx.fillRect(28+j*37%450, j%2?12:H-15, j%9+1, 3)
      ctx.save()
      ctx.translate(256, H*.53)
      ctx.rotate(-.032)
      ctx.fillStyle=tinta
      ctx.font='880 304px "Archivo Variable", sans-serif'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.fillText(t, 0, 0, 446)
      ctx.restore()
      map.needsUpdate=true
      return
    }
    ctx.fillStyle=fundo
    ctx.fillRect(0, 0, 512, H)
    ctx.strokeStyle=tinta
    ctx.lineWidth=2
    ctx.strokeRect(7, 7, 498, H-14)
    ctx.fillStyle=tinta
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.save()
    ctx.translate(256, H*(sub?.39:.53))
    ctx.rotate(-.017)
    ctx.font=(texto.includes('Aurora')?'italic bold ':'850 ')+Math.floor(H*(sub?.53:.8))+'px "Archivo Variable", sans-serif'
    ctx.fillText(t, 0, 0, 470)
    ctx.restore()
    ctx.font='650 '+H*.17+'px "Archivo Variable", sans-serif'
    ctx.fillText(sub, 256, H*.8, 450)
    map.needsUpdate=true
  }
  pintar()
  const m=new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({
    map,
    alphaTest:.45,
    side:T.DoubleSide,
    transparent:true,
    toneMapped:false
  }))
  m.position.set(x, y, z)
  m.name=texto
  p.add(m)
  m.userData.pintar=pintar
  m.userData.alto=H
  return m
}

export function cartaz(p:T.Object3D){
  const papel=placa(p, .41, 1.88, .021, .74, .79,'#fff7df','#28241e','')
  papel.rotation.z=-.044
  const mapa=papel.material.map!
  const ctx=(mapa.image as HTMLCanvasElement).getContext('2d')!
  const fundo=papel.userData.pintar
  let etapa=-1
  function desenhar(){
    fundo()
    ctx.save()
    ctx.textAlign='center'
    ctx.fillStyle='#322b23'
    ctx.font='750 104px "Archivo Variable"'
    ctx.fillText('sem site', 256, 148, 462)
    ctx.lineCap='round'
    ctx.lineWidth=14
    ctx.strokeStyle='#a6331d'
    if(etapa>0){
      ctx.beginPath()
      ctx.moveTo(32, 180)
      ctx.lineTo(32+445*Math.min(1, etapa/20), 180-3.4*Math.min(20, etapa))
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.rect(0, 234, Math.max(0, etapa-20)*26, 315)
    ctx.clip()
    ctx.translate(256, 367)
    ctx.rotate(-.09)
    ctx.fillStyle='#14533c'
    ctx.font='bold italic 141px "Segoe Print", "Comic Sans MS", cursive'
    ctx.fillText('tem site', 0, 0, 464)
    ctx.restore()
  }
  papel.userData.pintar=desenhar
  return (v:number)=>{
    papel.visible=v>.36&&v<.64
    const nova=Math.round(40*T.MathUtils.smoothstep(v, .39, .49))
    if(papel.visible&&nova!==etapa){
      etapa=nova
      desenhar()
    }
  }
}
