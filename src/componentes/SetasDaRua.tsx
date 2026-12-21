type Vizinha = { id: string } | undefined

function Seta({ lado, rotulo, traco, vizinha, aoIr }: {
  lado: 'anterior' | 'proxima'
  rotulo: string
  traco: string
  vizinha: Vizinha
  aoIr: (id: string) => void
}) {
  return (
    <button
      type="button"
      className={`botao-rua botao-rua-${lado}`}
      aria-label={rotulo}
      aria-disabled={!vizinha || undefined}
      onClick={() => vizinha && aoIr(vizinha.id)}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={traco} />
      </svg>
    </button>
  )
}

/** Setas por cima da rua, iguais na Buscar e na ficha. Na ponta da rua a seta apaga sem sumir: quem usa teclado não perde o lugar. */
export function SetasDaRua({ anterior, proxima, aoIr }: { anterior: Vizinha; proxima: Vizinha; aoIr: (id: string) => void }) {
  return (
    <>
      <Seta lado="anterior" rotulo="Empresa anterior" traco="m15 18-6-6 6-6" vizinha={anterior} aoIr={aoIr} />
      <Seta lado="proxima" rotulo="Próxima empresa" traco="m9 18 6-6-6-6" vizinha={proxima} aoIr={aoIr} />
    </>
  )
}
