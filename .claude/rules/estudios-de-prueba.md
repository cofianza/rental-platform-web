---
paths:
  - "components/expedientes/MarcaPrueba.tsx"
  - "lib/marcaPrueba.ts"
  - "lib/filtrosExpedientes.ts"
---

# Estudios de prueba

- **Test estudios (Oficina Virtual report of 25-nov, point 5):** an administrador or operador marks an estudio as a test one from its detail (`MarcaPruebaBoton` in [components/expedientes/MarcaPrueba.tsx](../../components/expedientes/MarcaPrueba.tsx), `ConfirmDialog` with an optional reason, `PATCH /expedientes/:id/prueba` via `useMarcaPrueba`); the API then leaves it out of the estudio figures (tabs, counts, approval rate, reports, export) and of the agency's/owner's estudio list — not of contracts, visits or payments (an estudio with a contract can't be marked); the solicitante still sees his own. Only Cofianza sees them: the detail gets `marca_prueba` (label + notice) and the Cofianza list has «Mostrar estudios de prueba» (`ToggleEstudiosPrueba`, off by default, `incluir_prueba=1` in the URL, its chip in `lib/filtrosExpedientes.ts`), whose rows carry `es_prueba` and the `EtiquetaPrueba` label; the tabs never count them (the header total does, and the filter note says so). Texts and the role rule live in [lib/marcaPrueba.ts](../../lib/marcaPrueba.ts). Review of 30-nov: with only that toggle on, an empty tab shows the tab's empty state without «Limpiar filtros» (`hayFiltrosQueEsconden` in `lib/filtrosExpedientes.ts`: the toggle adds rows, it hides none); a 409 `MARCA_PRUEBA_CAMBIADA` reloads the estudio (`useMarcaPrueba`); the Inicio's «Evaluaciones por habilitar» rows are the visits crossed with `acciones.evaluaciones_por_habilitar_ids` when the API sends them (`citasPorHabilitar` in `lib/conteosOficina.ts`; without the field, as before), so rows and total agree; generating or starting a contract on a test estudio is a 409 `ESTUDIO_DE_PRUEBA` whose message the existing toasts show.
