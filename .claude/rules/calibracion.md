---
paths:
  - "app/(dashboard)/admin/calibracion/page.tsx"
  - "components/calibracion/**"
  - "services/calibracionService.ts"
  - "lib/calibracionCoherencia.test.ts"
---

# Calibración del modelo (`/admin/calibracion`)

La API manda los valores, sus rangos, el permiso y las advertencias. La web pone el nombre, el texto, el orden y la unidad, todo en [components/calibracion/parametros.ts](../../components/calibracion/parametros.ts).

- **Orden por tema, no por Adenda.** `SECCIONES` es la única fuente: grupo, sección, subtema y lugar de cada clave. Un valor nuevo de la API lleva su entrada en `META` y su clave en una sola sección; si falta, sale en «Otros» con su clave (la prueba lo detecta para lo que esté en `META`).
- **Tres niveles de texto.** `corto`: la línea de la lista, una frase de hasta 100 caracteres que dice qué pasa si se cruza el valor. `queHace` y `excepciones` («condición → qué pasa»): solo en el diálogo. `ejemplo`: se recalcula con el valor que se escribe, así que cita `v`, nunca cifras fijas.
- **El texto es el de las reglas encendidas.** `metaDe(clave, valores)` y `nombreDe(clave, valores)` aplican `conA5d` y `conA7`, que **reemplazan** al texto base (no se suman). Pase siempre `valores`; sin ellos sale el texto anterior a la Adenda 5. Lo que aplica hoy con la Adenda 5 no habla de zona gris, analista ni coarrendatario.
- **Lo que no aplica hoy** (`rigeHoy`) va plegado al final de su sección, y en la búsqueda dice «No aplica hoy». Sigue editable para dejarlo listo.
- **El Resumen es el recorrido de la decisión**, con los números tocables dentro de las frases. Si cambia una regla del motor, cambie también ese recorrido ([Resumen.tsx](../../components/calibracion/Resumen.tsx)). Con la Adenda 5 apagada se muestra `EscalaDecision`.
- **Unidades:** la API guarda algunas partes como fracción (0,2); en pantalla se leen y se escriben en porcentaje (`conUnidad`, `aCampo`, `deCampo`).
- **El diálogo** abre en el valor de hoy y no se puede guardar hasta que cambie. El pie dice «Pasa de X a Y» y desde cuándo aplica; eso es la confirmación. `coherenciaA5d` adelanta mientras se escribe las reglas entre valores más usadas de `validarCoherencia`; la API las valida todas y su mensaje sale en el mismo pie. Si una regla cambia en la API, cámbiela también aquí. Un valor que alcanza a lo que ya está en curso lleva `enCurso: true`.
- **Repo público:** no agregue tarifas ni tablas de puntos reales en textos o pruebas; llegan de la API.
- **Direcciones:** la sección va en el `#`. Si cambia el id de una sección, agregue el anterior a `ANTERIORES` en [Menu.tsx](../../components/calibracion/Menu.tsx).
