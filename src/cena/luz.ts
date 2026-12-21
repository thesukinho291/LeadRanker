import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {cal} from './formas'

export function luz(scene:T.Scene, r:T.WebGLRenderer){
  scene.background=new T.Color(cal)
  r.toneMapping=T.ACESFilmicToneMapping
  r.toneMappingExposure=.84
  function estudio(){
    const sala=new RoomEnvironment()
    const filtro=new T.PMREMGenerator(r)
    const mapa=filtro.fromScene(sala, .05)
    scene.environment=mapa.texture
    scene.environmentIntensity=.42
    sala.dispose()
    filtro.dispose()
    return mapa
  }
  let mapa=estudio()
  const sol=new T.DirectionalLight(0xffe6c4, 4.3)
  sol.position.set(-13, 11.5, 5)
  sol.castShadow=true
  sol.shadow.mapSize.set(2048, 2048)
  Object.assign(sol.shadow.camera,{
    left:-14,
    right:14,
    top:14,
    bottom:-14,
    near:.1,
    far:42
  })
  sol.shadow.normalBias=.021
  sol.shadow.bias=-.00012
  sol.shadow.radius=5
  const piso=new T.Mesh(new T.PlaneGeometry(100, 100), new T.ShadowMaterial({opacity:.16}))
  piso.position.y=-.456
  piso.rotation.x=-Math.PI/2
  piso.receiveShadow=true
  scene.add(sol, new T.HemisphereLight(0xffffff, 0xe1d8ca, .36), piso)
  return {restaurar(){
    mapa.dispose()
    mapa=estudio()
  }, destruir(){
    mapa.dispose()
    sol.shadow.dispose()
  }}
}
