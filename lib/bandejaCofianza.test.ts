/**
 * Pruebas de lib/bandejaCofianza (la web no tiene vitest; se usa node:test). Correr con:
 * node --import <hook que resuelve imports relativos sin extensión a .ts> --test lib/bandejaCofianza.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  conteoDeBandeja,
  conteosDelCondicionado,
  corregirFiltroDeBandeja,
  esBandejaActiva,
  estudioFiltroDeBandeja,
  revisionCofianzaDisponible,
  seVeLaBandeja,
  type BandejaDeLaCola,
} from './bandejaCofianza'
import type { IExpedientesStats } from '../types/expediente'

const REVISION: BandejaDeLaCola = { estado: 'condicionado', clase: 'revision_cofianza' }
const SEGUNDO: BandejaDeLaCola = { estado: 'condicionado', clase: 'segundo_firmante' }
const BLOQUEADOS: BandejaDeLaCola = { estado: 'condicionado', clase: 'bloqueado', siHay: true }
const APROBADOS: BandejaDeLaCola = { estado: 'aprobado' }
const TODOS: BandejaDeLaCola = { estado: null }
const conteos = (extra: Partial<IExpedientesStats> = {}): IExpedientesStats => ({
  total: 20,
  por_estado: { borrador: 3, en_revision: 0, informacion_incompleta: 0, aprobado: 7, rechazado: 0, condicionado: 10, cerrado: 0 },
  ...extra,
})

test('la bandeja «En revisión de Cofianza» solo con el conteo de la API', () => {
  assert.equal(revisionCofianzaDisponible({ revision_cofianza: 4 }), true)
  assert.equal(revisionCofianzaDisponible({ revision_cofianza: 0 }), true)
  // null (la API no lo sabe), ausente (API anterior) o sin contadores: «Condicionados», como antes.
  assert.equal(revisionCofianzaDisponible({ revision_cofianza: null }), false)
  assert.equal(revisionCofianzaDisponible({}), false)
  assert.equal(revisionCofianzaDisponible(null), false)
})

test('el chip con que se pide cada bandeja', () => {
  assert.equal(estudioFiltroDeBandeja('condicionado', { revision_cofianza: 4 }), 'revision_cofianza')
  assert.equal(estudioFiltroDeBandeja('condicionado', { revision_cofianza: null }), 'todos')
  assert.equal(estudioFiltroDeBandeja('aprobado', { revision_cofianza: 4 }), 'todos')
  assert.equal(estudioFiltroDeBandeja(null, { revision_cofianza: 4 }), 'todos')
})

test('con la bandeja del condicionado elegida, el chip sigue lo que sabe la API', () => {
  // Llegan los contadores (o la URL traía solo el estado): se pide con el chip.
  assert.equal(corregirFiltroDeBandeja('condicionado', { revision_cofianza: 4 }, 'todos'), 'revision_cofianza')
  assert.equal(corregirFiltroDeBandeja('condicionado', { revision_cofianza: 4 }, undefined), 'revision_cofianza')
  // La API no lo sabe: todo el estado condicionado, sin el chip.
  assert.equal(corregirFiltroDeBandeja('condicionado', { revision_cofianza: null }, 'revision_cofianza'), 'todos')
  // Ya está bien, otra bandeja, sin contadores o «Turno del gestor»: nada que corregir.
  assert.equal(corregirFiltroDeBandeja('condicionado', { revision_cofianza: 4 }, 'revision_cofianza'), null)
  assert.equal(corregirFiltroDeBandeja('aprobado', { revision_cofianza: 4 }, 'todos'), null)
  assert.equal(corregirFiltroDeBandeja('condicionado', null, 'todos'), null)
  assert.equal(corregirFiltroDeBandeja('condicionado', { revision_cofianza: 4 }, 'requiere_accion'), null)
})

test('las tres pestañas del condicionado suman el estado, y cada una pide su chip', () => {
  const stats = conteos({ revision_cofianza: 8, segundo_firmante: 2, bloqueado: 0 })
  const numeros = [REVISION, SEGUNDO, BLOQUEADOS].map((b) => conteoDeBandeja(b, stats))
  assert.deepEqual(numeros, [8, 2, 0])
  assert.equal(numeros.reduce((a, n) => (a ?? 0) + (n ?? 0), 0), stats.por_estado.condicionado)
  assert.equal(conteoDeBandeja(TODOS, stats), 20)
  assert.equal(conteoDeBandeja(APROBADOS, stats), 7)
  assert.equal(estudioFiltroDeBandeja('condicionado', stats, 'segundo_firmante'), 'segundo_firmante')
  assert.equal(estudioFiltroDeBandeja('condicionado', stats, 'bloqueado'), 'bloqueado')
  assert.equal(estudioFiltroDeBandeja('condicionado', stats, 'revision_cofianza'), 'revision_cofianza')
})

test('la pestaña elegida es la de su chip, no todas las del mismo estado', () => {
  const elegidas = (filtro?: Parameters<typeof esBandejaActiva>[2]) =>
    [REVISION, SEGUNDO, BLOQUEADOS, APROBADOS].filter((b) => esBandejaActiva(b, 'condicionado', filtro))
  assert.deepEqual(elegidas('segundo_firmante'), [SEGUNDO])
  assert.deepEqual(elegidas('bloqueado'), [BLOQUEADOS])
  assert.deepEqual(elegidas('revision_cofianza'), [REVISION])
  // Todo el estado condicionado («Condicionados», con una API que no los separa): la primera.
  assert.deepEqual(elegidas('todos'), [REVISION])
  assert.deepEqual(elegidas(undefined), [REVISION])
  assert.equal(esBandejaActiva(APROBADOS, 'aprobado', 'todos'), true)
  assert.equal(esBandejaActiva(TODOS, null, 'todos'), true)
  assert.equal(esBandejaActiva(TODOS, 'aprobado', 'todos'), false)
})

test('«Con segundo firmante» se ve siempre que la API la cuenta; «Bloqueados por listas», solo con alguno', () => {
  const stats = conteos({ revision_cofianza: 10, segundo_firmante: 0, bloqueado: 0 })
  assert.equal(seVeLaBandeja(SEGUNDO, stats, false), true)
  assert.equal(seVeLaBandeja(BLOQUEADOS, stats, false), false)
  assert.equal(seVeLaBandeja(BLOQUEADOS, conteos({ revision_cofianza: 9, segundo_firmante: 0, bloqueado: 1 }), false), true)
  // La elegida siempre se ve (p. ej. desde un enlace, o si se quedó sin estudios).
  assert.equal(seVeLaBandeja(BLOQUEADOS, stats, true), true)
})

test('si la API no las separa: una sola pestaña con todo el estado, sin las otras dos ni un 0 falso', () => {
  for (const stats of [conteos(), conteos({ revision_cofianza: null, segundo_firmante: null, bloqueado: null })]) {
    assert.equal(conteoDeBandeja(REVISION, stats), 10)
    assert.equal(seVeLaBandeja(REVISION, stats, false), true)
    assert.equal(seVeLaBandeja(SEGUNDO, stats, false), false)
    assert.equal(seVeLaBandeja(BLOQUEADOS, stats, false), false)
    // Elegida desde un enlace: se ve, con «—».
    assert.equal(seVeLaBandeja(SEGUNDO, stats, true), true)
    assert.equal(conteoDeBandeja(SEGUNDO, stats), null)
  }
  // Mientras cargan los contadores.
  assert.equal(seVeLaBandeja(SEGUNDO, null, false), false)
  assert.equal(seVeLaBandeja(APROBADOS, null, false), true)
})

test('los conteos que trae la API: solo un número sirve, y lo que no vino no se inventa', () => {
  assert.deepEqual(conteosDelCondicionado({ revision_cofianza: 8, segundo_firmante: 2, bloqueado: 0, total: 1 }), {
    revision_cofianza: 8,
    segundo_firmante: 2,
    bloqueado: 0,
  })
  assert.deepEqual(conteosDelCondicionado({ revision_cofianza: null, segundo_firmante: '2' }), { revision_cofianza: null, segundo_firmante: null })
  assert.deepEqual(conteosDelCondicionado({ total: 3 }), {})
  assert.deepEqual(conteosDelCondicionado(undefined), {})
})

test('el chip de las otras dos pestañas no se corrige', () => {
  assert.equal(corregirFiltroDeBandeja('condicionado', { revision_cofianza: 4 }, 'segundo_firmante'), null)
  assert.equal(corregirFiltroDeBandeja('condicionado', { revision_cofianza: null }, 'bloqueado'), null)
})
