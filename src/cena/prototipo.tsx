import {criarCena} from './criarCena'
const cena=criarCena(document.querySelector('canvas')!)
Object.assign(window,{cena})
const titulos=['Escolha a cidade e o ramo. A lista vem do mapa.','Cada empresa ganha uma nota, com o motivo ao lado.','A IA dá um palpite. Errou? Você corrige ali mesmo.','Você lê a mensagem antes de ela sair no WhatsApp.','Um clique e o lead entra no seu CRM.']
const q=Number(new URLSearchParams(location.search).get('quadro'))
function atualizar(){
 const p=scrollY/(innerHeight*4)
 cena.progresso(p);document.querySelector('h1')!.textContent=titulos[Math.round(p*4)]}
if(Number.isInteger(q)&&q>=1&&q<=5){
 document.body.style.height='100vh';cena.quadro(q as 1|2|3|4|5);document.querySelector('h1')!.textContent=titulos[q-1]
}else{addEventListener('scroll',atualizar);addEventListener('resize',atualizar);atualizar()}
