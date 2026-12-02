// Usinas liberadas para quem está usando o site (definido no login). Todas as telas filtram por aqui;
// a proteção real dos arquivos continua sendo a permissão do SharePoint.
import { usinasPermitidas, type Usuario } from './usuarios'

let permitidas: string[] | null = null

export function definirUsuarioAcesso(u?: Pick<Usuario, 'papel' | 'usinas'>) {
  permitidas = usinasPermitidas(u)
}
export const usinaLiberada = (usina: string) => !permitidas || permitidas.includes(usina)
export const usinasLiberadas = <T extends string>(lista: readonly T[]): T[] => lista.filter((u) => usinaLiberada(u))
