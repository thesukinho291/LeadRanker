import { useState } from 'react'
import { supabase } from './supabase'

export function useEntrar() {
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function entrarComGoogle() {
    setErro('')
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      })
      if (error) throw error
    } catch {
      setErro('Não consegui abrir o login do Google. Tente de novo.')
    }
  }

  async function verDemonstracao() {
    setErro('')
    setCarregando(true)
    try {
      const { error } = await supabase.auth.signInAnonymously()
      if (error) throw error
    } catch {
      setErro('Não consegui abrir a demonstração agora. Tente de novo em instantes.')
    } finally {
      setCarregando(false)
    }
  }

  return { erro, carregando, entrarComGoogle, verDemonstracao }
}
