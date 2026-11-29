# Desplazamiento del formulario de edición — 29/11/2026

La incidencia corresponde a `/admin/pos/inventario`: el recuadro de edición publicado podía superar la altura de la ventana sin ofrecer desplazamiento interno. La captura aportada tiene un viewport de 831 × 571 px. La fuente publicada recuperada en la consolidación confirma que ese recuadro carecía de `max-height` y `overflow-y`.

## Corrección local

- La edición utiliza el diálogo común de la versión consolidada. Se reforzó su límite de altura a `calc(100dvh - 2rem)`, con márgenes de 16 px, desplazamiento vertical interno y contención del desplazamiento para que la rueda no pase al inventario de fondo.
- El espacio de desplazamiento alrededor de los controles facilita llegar a los campos y botones mediante teclado.
- Una prueba nueva reprodujo un fallo adicional: al cerrar, el efecto de foco del inventario sobrescribía la restauración del diálogo y enfocaba el buscador. Los formularios dejan esa responsabilidad al diálogo; el historial conserva su restauración propia.
- Se añadieron seis pruebas de navegador a la suite existente. Comprueban rueda, recorrido con Tab, regreso hacia arriba, valores intactos, ausencia de escrituras al recorrer/cancelar y devolución del foco al botón «Editar».

Fuentes: [diálogo común](../../src/components/AdminDialog.tsx), [inventario](../../src/app/admin/pos/inventario/page.tsx) y [regresión de navegador](../../scripts/e2e/dialog-scroll.spec.ts).

## Comprobaciones realizadas

| Comprobación                                                  | Resultado   |
| ------------------------------------------------------------- | ----------- |
| TypeScript y compilación de producción                        | Aprobados   |
| Prueba de comportamiento del inventario                       | 1 aprobada  |
| Regresiones de desplazamiento y foco                          | 6 aprobadas |
| Accesibilidad automática de los cuatro diálogos de inventario | 4 aprobadas |
| Recorrido existente de alta con teclado y cancelación         | 4 aprobadas |

Las 14 pruebas seleccionadas de navegador finalizaron sin fallos, reintentos ni omisiones. Se verificó edición a 320 × 568, 390 × 844, 768 × 844, **831 × 571** y 1440 × 900 px, además de reducir la altura a **390 × 420** con el formulario abierto. Se llega a «Guardar Cambios», se vuelve al inicio y el inventario de fondo mantiene su posición. Precio y stock conservan sus valores; no se guarda una edición durante estas pruebas.

La verificación se realizó con Chrome, una compilación local de producción y una base temporal aislada con datos ficticios, eliminada al terminar. El primer arranque falló por DNS antes de abrir el navegador; el reintento con acceso de red permitió ejecutar las pruebas. Se ajustó la aserción de visibilidad a la precisión de píxel del navegador: un botón completamente visible puede producir una proporción de intersección de `0.999999`.

[Resultados y hashes de las fuentes](resultados.json). Los registros y respaldos de esta intervención están en `scratch/implementation-2026-11-29-scroll`, excluido de Git y del despliegue.

## Evidencia visual

- [Inicio del recuadro, 831 × 571](edicion-inicio.png).
- [Botones inferiores accesibles, 831 × 571](edicion-botones-accesibles.png).
- [Botones accesibles con altura reducida, 390 × 420](edicion-altura-reducida.png).

Las tres capturas se revisaron visualmente. Contienen únicamente datos de prueba.

## Repetición

```powershell
npm run typecheck
npm run build
node --test scripts/tests/inventory-interactions.test.cjs
npm run test:e2e -- scripts/e2e/dialog-scroll.spec.ts scripts/e2e/accessibility.spec.ts scripts/e2e/project.spec.ts --grep "edición:|accesibilidad del diálogo|foco contenido"
```

Este informe cubre la selección anterior; las suites completas del 23/11 mantienen su evidencia histórica y no se presentan como ejecutadas de nuevo. La reducción de viewport no sustituye una comprobación con teclado virtual, Safari o iPhone físicos.

No se desplegó. Para que el arreglo aparezca en el dominio público hay que publicar la versión consolidada en la etapa prevista, con su verificación y reversión.
