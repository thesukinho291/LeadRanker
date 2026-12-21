// Provisória: só ocupa o lugar da rua em 3D enquanto as telas são montadas.
import type { PropsRua } from '../rua/contrato'

export function Rua({ cena, enquadramento }: PropsRua) {
  const loja = cena.tipo === 'lojas' ? cena.lojas.find((l) => l.id === cena.atual) : undefined
  return (
    <div aria-hidden="true" data-enquadramento={enquadramento} className="grid h-full place-items-center bg-stone-200 text-stone-600">
      {loja ? `${loja.nome} ${loja.nota}` : cena.tipo}
    </div>
  )
}
