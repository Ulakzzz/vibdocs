// "Herdar do mês anterior": traz as anomalias do rascunho do mês anterior da mesma área (situações crônicas).
import { useEffect, useState } from 'react'
import { mesCurto } from '../lib/historico'
import { herdarAnomalias, mesAnterior, temConteudo } from '../lib/herdar'
import { lerDaPasta, lerLocal, maisRecente } from '../lib/rascunho'
import type { Relatorio } from '../lib/relatorio'
import { avisar } from '../ui/Avisos'
import { btn, btnPri } from './campos'

type Atualizar = (f: (r: Relatorio) => Relatorio) => void

export function HerdarMesAnterior({ r, atualizar, raiz }: { r: Relatorio; atualizar: Atualizar; raiz?: FileSystemDirectoryHandle }) {
  const mes = mesAnterior(r.mesReferencia)
  const [anterior, setAnterior] = useState<Relatorio | null>()
  useEffect(() => {
    let vivo = true
    setAnterior(undefined)
    void (async () => {
      const local = await lerLocal(r.usina, mes, r.sigla)
      const pasta = raiz ? await lerDaPasta(raiz, r.usina, mes, r.sigla) : undefined
      if (vivo) setAnterior(maisRecente(local, pasta) ?? null)
    })()
    return () => {
      vivo = false
    }
  }, [r.usina, r.sigla, mes, raiz])

  if (r.avulso || anterior === undefined) return null
  const nome = mesCurto(mes)
  const vazio = !r.equipamentos.some((e) => temConteudo(r.anomalias[e.local]))
  const herdaveis = anterior ? r.equipamentos.filter((e) => temConteudo(anterior.anomalias[e.local])).length : 0

  const herdar = () => {
    if (!anterior) return
    const conflito = r.equipamentos.some((e) => temConteudo(r.anomalias[e.local]) && temConteudo(anterior.anomalias[e.local]))
    const sobrescrever = conflito && window.confirm('Algumas anomalias deste mês já têm texto. Substituir pelo texto do mês anterior?\n\nOK = substituir · Cancelar = manter o que já foi escrito')
    // contagem pelo estado atual; a mudança em si passa pelo atualizar (mantém o desfazer e o salvamento)
    const res = herdarAnomalias(r, anterior, sobrescrever)
    atualizar((x) => herdarAnomalias(x, anterior, sobrescrever).relatorio)
    avisar(
      `${res.copiadas} anomalia${res.copiadas === 1 ? '' : 's'} trazida${res.copiadas === 1 ? '' : 's'} de ${nome}${res.ignoradas ? ` · ${res.ignoradas} mantida${res.ignoradas === 1 ? '' : 's'} como estava${res.ignoradas === 1 ? '' : 'm'}` : ''}. Datas de medição ficam em branco.`,
      'ok',
    )
  }

  if (!anterior)
    return vazio ? <p className="text-xs text-cinza">Não há rascunho de {nome} para esta área (nada para herdar do mês anterior).</p> : null

  return (
    <div className={vazio ? 'herdar-destaque' : 'flex flex-wrap items-center gap-3'}>
      {vazio && (
        <p className="text-sm">
          <b>Relatório de {nome} encontrado.</b> {herdaveis} equipamento{herdaveis === 1 ? '' : 's'} deste mês {herdaveis === 1 ? 'tem' : 'têm'} anomalia lá. Trazer
          situação, recomendação, GUT, notas PR e imagens? (data da medição fica em branco)
        </p>
      )}
      <button type="button" className={vazio ? btnPri : btn} disabled={!herdaveis} onClick={herdar}>
        Herdar do mês anterior ({nome})
      </button>
    </div>
  )
}
