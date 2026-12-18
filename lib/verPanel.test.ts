/** Pruebas de lib/verPanel (node:test). Correr con: npx --yes tsx@4 --test lib/verPanel.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encenderPanel, idRealDeLaSesion, olvidarPanel, panelActivo, parsearPanelGuardado, quitarPanelGuardado, rutaDeLaSesion, rutaDeVuelta } from './verPanel'

const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'

test('lo guardado se valida: uuid, rol conocido y vuelta solo a las listas', () => {
  assert.deepEqual(parsearPanelGuardado(JSON.stringify({ perfilId: ID, rol: 'inmobiliaria', nombre: 'Ejemplo', volverA: '/propietarios' })), {
    perfilId: ID,
    rol: 'inmobiliaria',
    nombre: 'Ejemplo',
    volverA: '/propietarios',
  })
  assert.equal(parsearPanelGuardado(null), null)
  assert.equal(parsearPanelGuardado('no es json'), null)
  assert.equal(parsearPanelGuardado(JSON.stringify({ perfilId: 'x', rol: 'inmobiliaria' })), null)
  assert.equal(parsearPanelGuardado(JSON.stringify({ perfilId: ID, rol: 'administrador' })), null)
  const raro = parsearPanelGuardado(JSON.stringify({ perfilId: ID, rol: 'propietario', volverA: 'https://otro.sitio' }))
  assert.equal(raro?.volverA, '/inmobiliarias')
  assert.equal(raro?.nombre, '')
})

test('la sesión del administrador y la activación van sin cabecera; «Mi cuenta» y lo demás, con ella', () => {
  for (const r of ['/auth/me', '/auth/me/', '/auth/permissions', '/auth/refresh', '/auth/logout', `/admin/ver-panel/${ID}`])
    assert.equal(rutaDeLaSesion(r), true, r)
  for (const r of ['/auth/me/perfil', '/auth/change-password', '/expedientes', '/notificaciones', '/oficina-virtual/conteos?secciones=estudios'])
    assert.equal(rutaDeLaSesion(r), false, r)
})

test('rutaDeVuelta solo devuelve una lista conocida', () => {
  assert.equal(rutaDeVuelta(null), '/inmobiliarias')
  assert.equal(rutaDeVuelta({ perfilId: ID, rol: 'propietario', nombre: '', volverA: '/propietarios' }), '/propietarios')
  assert.equal(rutaDeVuelta({ perfilId: ID, rol: 'propietario', nombre: '', volverA: '//otro' }), '/inmobiliarias')
})

test('encender y olvidar el panel en memoria', () => {
  assert.equal(panelActivo(), null)
  encenderPanel({ perfilId: ID, rol: 'inmobiliaria', nombre: 'Ejemplo', volverA: '/inmobiliarias' }, 'admin-1')
  assert.equal(panelActivo()?.perfilId, ID)
  assert.equal(idRealDeLaSesion(), 'admin-1')
  // «Salir del panel» solo borra lo guardado: si se cancela la salida, la vista (y el bloqueo) siguen.
  quitarPanelGuardado()
  assert.equal(panelActivo()?.perfilId, ID)
  olvidarPanel()
  assert.equal(panelActivo(), null)
  assert.equal(idRealDeLaSesion(), null)
})
