import { useState } from 'react'
import { supabase } from './supabase'

export function useEntrar() {
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function entrarComGoogle() {
    setErro('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) setErro('Não consegui abrir o login do Google. Tente de novo.')
  }

  async function verDemonstracao() {
    setErro('')
    setCarregando(true)
    const { error } = await supabase.auth.signInAnonymously()
    setCarregando(false)
    if (error) setErro('Não consegui abrir a demonstração agora. Tente de novo em instantes.')
  }

  return { erro, carregando, entrarComGoogle, verDemonstracao }
}
