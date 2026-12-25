---
paths:
  - "components/ui/**"
  - "components/layout/**"
  - "components/dashboard/**"
  - "app/(dashboard)/**"
  - "app/(auth)/**"
  - "app/(public)/**"
  - "app/globals.css"
---

# Apariencia

Una misma cosa se ve igual en todas las pantallas. Antes de dibujar una pieza, use la que ya existe:

| Pieza | De dónde sale |
|---|---|
| Botón | [Button](../../components/ui/Button.tsx) (o `buttonClasses` en un `Link`): el principal es **verde** (`primary-700`), también dentro de un aviso ámbar, el secundario va con borde. Uno solo principal por pantalla o bloque |
| Naranja (`coral`) | Avisos, contadores de algo pendiente y la pestaña activa de la Oficina Virtual. Nunca un botón |
| Título de la pantalla | [PageHeader](../../components/ui/PageHeader.tsx): `h1`, alineado a la izquierda igual que el contenido; sin rótulo encima. La fuente de la marca (`font-display`) solo va en el logo y en las páginas públicas |
| Filtro rápido | [ChipFiltro](../../components/ui/ChipFiltro.tsx), con su contador |
| Cifra (KPI) | [KPICard](../../components/ui/KPICard.tsx); en las secciones del panel, `Kpi` de `_shared` es la misma |
| Tarjeta | `rounded-xl border border-gray-200 bg-white`, sin sombra (`rounded-2xl` solo en la pantalla de resultado, por el diseño de Gerencia). Los campos y botones, `rounded-lg` |
| Encabezado de tabla | `text-xs font-semibold uppercase tracking-wide text-gray-600` sobre `bg-gray-50`. Una tabla pequeña dentro de un detalle puede ir más discreta |
| Fecha | `formatDate` («28 dic 2026») y `formatDateTime` («28 dic 2026, 7:00 p. m.») de [lib/constants.ts](../../lib/constants.ts); «p. m.» ya trae su punto: no se le agrega otro. Dentro de una frase puede ir la fecha larga («28 de diciembre de 2026») y, en listas con «Hoy» y «Ayer», el día y el mes. `fechaCondicion` repite el texto de la API, y la bitácora muestra también los segundos |
| Número | «N.º», y el del estudio con `formatNumeroEstudio`; con `tabular-nums` y sin letra de máquina (`font-mono`), que queda para direcciones IP, hashes y códigos |

**Tablas en el celular.** Una lista larga lleva su versión de tarjetas. Una tabla sencilla usa la clase `tabla-apilable` con `style={titulosApilables([…])}` ([lib/tablaApilable.ts](../../lib/tablaApilable.ts)): por debajo de 768 px cada fila es una ficha con el nombre de la columna delante de cada dato. `Tabla` de `_shared` ya la trae. Los títulos van en el mismo orden que las columnas; el de las acciones va vacío. La primera columna hace de título de la ficha; si no sirve para eso (un orden, por ejemplo), su celda lleva `data-dato` (en `Td`, `conRotulo`).
