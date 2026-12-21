import * as T from 'three'
import {cal} from './formas'
export function luz(scene:T.Scene){
 scene.background=new T.Color(cal)
 const sol=new T.DirectionalLight(0xfff2dc,2.25)
 sol.position.set(-9,8,7);sol.castShadow=true;sol.shadow.mapSize.set(2048,2048)
 Object.assign(sol.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:.1,far:40})
 sol.shadow.normalBias=.018;sol.shadow.radius=4
 const piso=new T.Mesh(new T.PlaneGeometry(100,100),new T.ShadowMaterial({opacity:.16}))
 piso.position.y=-.59;piso.rotation.x=-Math.PI/2;piso.receiveShadow=true
 scene.add(sol,new T.HemisphereLight(0xffffff,0xede7df,1.67),piso)
 return sol
}
