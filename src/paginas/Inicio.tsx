// Porta de entrada: conta sem empresas (e a demonstração) começa na busca; quem já tem empresas vai direto a elas.
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { api } from '../lib/api'

export function Inicio({ anonimo }: { anonimo: boolean }) {
  const [destino, setDestino] = useState(anonimo ? '/buscar' : '')

  useEffect(() => {
    if (anonimo) return
    let vivo = true
    api<{ total: number }>('GET', '/leads/resumo')
      .then((r) => vivo && setDestino(r.total > 0 ? '/leads' : '/buscar'))
      .catch(() => vivo && setDestino('/leads'))
    return () => {
      vivo = false
    }
  }, [anonimo])

  return destino ? <Navigate to={destino} replace /> : <p role="status" className="sr-only">Abrindo…</p>
}
