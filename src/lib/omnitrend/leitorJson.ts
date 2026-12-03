// Banco Omnitrend FICTÍCIO da demonstração: as mesmas tabelas do .mdb (T_TreeInfo, T_MeasValue…), gravadas em JSON
// num arquivo com nome .mdb. O worker reconhece pelo primeiro caractere ("{") e lê com este leitor em vez do MDBReader;
// o resto (BancoOmnitrend, tela do banco, vínculos) é o mesmo código do banco real.
type Linha = Record<string, unknown>

export const FORMATO_DEMO = 'vibdocs-demo-omnitrend'

export interface ArquivoDemo {
  formato: typeof FORMATO_DEMO
  tabelas: Record<string, Linha[]>
}

const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export const paraB64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Leitor com a mesma interface do MDBReader usada por BancoOmnitrend. Blobs vêm como { b64 }. */
export function leitorJson(texto: string) {
  const arq = JSON.parse(texto) as ArquivoDemo
  if (arq.formato !== FORMATO_DEMO) throw new Error('Arquivo de banco desconhecido.')
  const tabelas: Record<string, Linha[]> = {}
  for (const [nome, linhas] of Object.entries(arq.tabelas))
    tabelas[nome] = linhas.map((l) => {
      const o: Linha = {}
      for (const [k, v] of Object.entries(l)) o[k] = v && typeof v === 'object' && 'b64' in v ? deB64((v as { b64: string }).b64) : v
      return o
    })
  return {
    getTableNames: () => Object.keys(tabelas),
    getTable: (n: string) => {
      const linhas = tabelas[n] ?? []
      return {
        rowCount: linhas.length,
        getData: (o?: { columns?: string[]; rowOffset?: number; rowLimit?: number }) => {
          const de = o?.rowOffset ?? 0
          const parte = linhas.slice(de, o?.rowLimit === undefined ? undefined : de + o.rowLimit)
          return o?.columns ? parte.map((l) => Object.fromEntries(o.columns!.map((c) => [c, l[c]]))) : parte
        },
      }
    },
  }
}
