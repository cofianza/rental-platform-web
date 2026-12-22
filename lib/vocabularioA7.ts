/**
 * Adenda 7 §4.4, «Roles visibles»: a la inmobiliaria y al propietario, con la adenda vigente, las personas del
 * estudio son solo «Arrendatario» y «Segundo firmante», cada una «Aprobado» o «No aprobado». Salen de la
 * interfaz «solicitante», «coarrendatario», «titular del estudio» y «no califica».
 *
 * Los textos se siguen escribiendo una vez, con las palabras de siempre (Cofianza y la vista anterior los ven
 * igual), y se traducen aquí al mostrarlos: solo para leer, nunca en una comparación (las etiquetas que la web
 * compara con la API, como «No califica» o «Titular del estudio», se comparan antes de traducir). Las reglas de
 * la API (`src/modules/estudios/vocabulario-a7.ts`), más las de textos de la API que ella no traduce
 * (`siguiente_accion_texto`, `desenlace_texto`, insignias) y las etiquetas que solo escribe la web. Traducir dos
 * veces no cambia nada.
 */

/** En orden: las etiquetas y frases largas antes que las palabras sueltas. */
const REEMPLAZOS: ReadonlyArray<readonly [RegExp, string]> = [
  // Etiquetas enteras.
  [/^Titular del estudio$/, 'Arrendatario'],
  [/^No califica$/, 'No aprobado'],
  [/^No califica:/, 'No aprobado:'],
  [/^Solicitante anterior$/, 'Persona anterior'],
  [/Segundo firmante \(coarrendatario\)/g, 'Segundo firmante'],
  // §4.5: el arrendatario puede ser quien entró como segundo firmante; la verificación de listas es de una persona.
  // §4.5: el arrendatario puede ser quien entró como segundo firmante. Los textos que hablan de la persona declarada
  // que no queda (reemplazarla, retirarla) no nombran un rol: «el arrendatario» señalaría a la otra persona.
  [/El solicitante no cumple las condiciones\. Puede reemplazarlo por otra persona desde el estudio\./g, 'Una de las personas del estudio no cumple las condiciones. Puede reemplazarla por otra desde el estudio.'],
  [/Retire al solicitante desde el estudio/g, 'Retire desde el estudio a la persona con la coincidencia'],
  [/No se puede cambiar al solicitante: si necesita continuar con otra persona,/g, 'No se puede cambiar a esta persona: si necesita continuar con otra,'],
  [/La persona nueva ya está cargada como solicitante de este estudio/g, 'La persona nueva ya está cargada en este estudio'],
  [/El solicitante del estudio cambió mientras tanto\./g, 'Las personas del estudio cambiaron mientras tanto.'],
  [/no puede volver a entrar como solicitante\./g, 'no puede volver a entrar al estudio.'],
  [/No pudimos preparar el cambio del solicitante\./g, 'No pudimos preparar el cambio de persona.'],
  [/No encontramos al solicitante de este estudio\./g, 'No encontramos a la persona que sale de este estudio.'],
  [/sobre la evaluación vigente del solicitante\./g, 'sobre la evaluación vigente del estudio.'],
  [/Primero retire al solicitante, que tiene la coincidencia/g, 'Primero retire a la persona que tiene la coincidencia'],
  [/El solicitante de este estudio está cambiando: espere el resultado de la persona nueva antes de hacer otro cambio\./g, 'Ya hay un cambio de persona en curso en este estudio: espere el resultado de la persona nueva antes de hacer otro.'],
  [/el estudio queda con ella como titular y el contrato va a su nombre\./g, 'el contrato va a su nombre como arrendatario.'],
  // §4.4: cada persona, «Aprobado» o «No aprobado»; las insignias que no aprueban se dicen así.
  [/^No pasó$/, 'No aprobado'],
  [/^No alcanza$/, 'No aprobado'],
  [/^No alcanza como segundo firmante$/, 'No aprobado'],
  [/\buna verificación del solicitante\b/g, 'la verificación de una persona del estudio'],
  [/\bverifica al solicitante\b/g, 'verifica a una persona del estudio'],
  [/\bverificación del solicitante\b/g, 'verificación de una persona del estudio'],
  // «Califica» = «queda aprobado».
  [/\bno califica\b/g, 'no queda aprobado'],
  [/\bSi califica\b/g, 'Si el segundo firmante queda aprobado'],
  [/\bsi califica\b/g, 'si queda aprobado'],
  [/\bque califique\b/g, 'que quede aprobado'],
  // Las de la API.
  [/el número de documento coincide con el del titular del estudio/g, 'el número de documento es el mismo'],
  [/\b(El|el|del|al) titular del estudio\b/g, '$1 arrendatario'],
  // «el titular de la inmobiliaria» (quien la administra) y «el titular de estos datos» (Habeas Data) se quedan.
  [/\b(El|el|del|al) titular\b(?! de (?:la|las|los|estos|sus) )/g, '$1 arrendatario'],
  [/\bcomo titular\b/g, 'como arrendatario'],
  [/\bcoarrendatarios\b/g, 'segundos firmantes'],
  [/\bCoarrendatarios\b/g, 'Segundos firmantes'],
  [/\bcoarrendatario\b/g, 'segundo firmante'],
  [/\bCoarrendatario\b/g, 'Segundo firmante'],
  [/\bsolicitantes\b/g, 'arrendatarios'],
  [/\bSolicitantes\b/g, 'Arrendatarios'],
  [/\bsolicitante\b/g, 'arrendatario'],
  [/\bSolicitante\b/g, 'Arrendatario'],
]

/** El texto con los nombres de la Adenda 7 §4.4. Pura. */
export function textoA7(texto: string): string {
  return REEMPLAZOS.reduce((t, [patron, por]) => t.replace(patron, por), texto)
}

/** Con el vocabulario (`a7`) o tal cual. Deja pasar null y undefined. */
export function conVocabulario<T extends string | null | undefined>(a7: boolean, texto: T): T {
  return (a7 && typeof texto === 'string' ? textoA7(texto) : texto) as T
}
