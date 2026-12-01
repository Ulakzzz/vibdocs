// Nota do equipamento: o que a equipe já sabe dele (ex.: "a base sempre quebra"). Uso interno, não sai no relatório.
import { useState } from 'react'
import { salvarNota, type Cadastro } from '../lib/cadastro'
import { useConfig } from '../lib/config'

const data = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '')

export function NotaEquipamento({ tag, autor, pode = true }: { tag: string; autor: string; pode?: boolean }) {
  const it = useConfig<Cadastro>('cadastro-equipamentos')?.[tag]
  const [editando, setEditando] = useState<string>()
  const [salvando, setSalvando] = useState(false)
  const gravar = async () => {
    if (editando === undefined) return
    setSalvando(true)
    try {
      await salvarNota(tag, editando, autor)
      setEditando(undefined)
    } finally {
      setSalvando(false)
    }
  }

  if (editando !== undefined)
    return (
      <div className="nota-equip">
        <label className="nota-equip-rot" htmlFor={`nota-${tag}`}>
          Nota do equipamento
        </label>
        <textarea
          id={`nota-${tag}`}
          className="campo"
          rows={3}
          autoFocus
          value={editando}
          placeholder="Ex.: a base costuma trincar; conferir chumbadores em toda coleta."
          onChange={(e) => setEditando(e.target.value)}
        />
        <div className="mt-2 flex gap-2">
          <button type="button" className="bt bt-pri bt-mini" disabled={salvando} onClick={() => void gravar()}>
            Salvar nota
          </button>
          <button type="button" className="bt bt-fantasma bt-mini" onClick={() => setEditando(undefined)}>
            Cancelar
          </button>
        </div>
      </div>
    )

  if (!it?.nota)
    return pode ? (
      <button type="button" className="nota-equip-add" onClick={() => setEditando('')}>
        + Adicionar nota do equipamento
      </button>
    ) : null

  return (
    <div className="nota-equip" data-nota-equip>
      <div className="flex items-baseline justify-between gap-2">
        <span className="nota-equip-rot">Nota do equipamento</span>
        {pode && (
          <button type="button" className="bt bt-fantasma bt-mini" onClick={() => setEditando(it.nota ?? '')}>
            Editar
          </button>
        )}
      </div>
      <p className="whitespace-pre-line text-sm">{it.nota}</p>
      {(it.notaAutor || it.notaData) && (
        <small className="text-cinza">
          {[it.notaAutor, data(it.notaData)].filter(Boolean).join(' · ')}
        </small>
      )}
    </div>
  )
}
