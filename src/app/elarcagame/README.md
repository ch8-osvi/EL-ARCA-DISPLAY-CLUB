# EL ARCA TYCOON 2.0 · Cienfuegos

Abre `/elarcagame` con `npm run dev`. La simulación usa React y TypeScript con pasos de 50 ms, transiciones CSS y un plano con ocho direcciones. Los productos y cobros son ficticios. El juego no usa las API del negocio. Se excluye su ruta de los dos sistemas de analítica comercial.

## Primera partida

Noé comienza con un único refresco y sin límite de tiempo. Al tocar la nevera espera a que la burbuja se ilumine y tócala para cobrar. La siguiente visita enseña el pedido doble y los accesorios. Las pistas continúan en Tienda y Mejoras. Las partidas antiguas conservan su progreso. En Pausa puedes omitir la guía o elegir «Practicar con Noé» para repetirla sin guardar encima de tu partida. Al recargar durante la práctica se recupera la partida original.

Cada burbuja indica el precio acordado. En Ventas se conservan los últimos cinco recibos, con coste de reposición, margen, propina, comisiones y premios. A precio normal, el refresco se vende por 25 y cuesta 10. La funda, el cable y la mica se venden por 40 y cuestan 16. La compra de stock descuenta el coste una sola vez.

## Controles

- Toca el suelo para caminar y cancelar tareas pendientes. Toca estaciones y pedidos para encadenar acciones. Puedes pulsar la nevera, las confituras y las dos burbujas sin esperar entre toques. Noé recoge y entrega en ese orden. La bolsa empieza con cuatro espacios y puede ampliarse a ocho. Las teclas 1 a 5 eligen estaciones. Espacio entrega con el foco fuera de los botones.
- Ventas muestra cada pedido, su importe acordado, la bolsa, el objetivo y la caja de hoy o ayer. Los menús y la pestaña oculta pausan la simulación. El día dura tres minutos de juego activo, con mañana, hora punta y tarde. No hay niveles ni reinicios diarios del negocio.
- Cada cliente tiene su plazo. Las urgencias dan menos tiempo. Una entrega rápida puede generar propina. Completar cinco ventas personales seguidas sin abandonos da 45 monedas una vez por día. Las ventas automáticas no aumentan la racha. Si alguien se marcha, puedes reutilizar los artículos o devolverlos desde Tienda.
- Tienda muestra el margen unitario antes de comisiones. Oferta baja precios un 15 %, aumenta visitas y paciencia. Premium sube un 20 %, espacia visitas y reduce paciencia. Se redondea por unidad. El precio se fija al llegar. Las fundas, los cables y las micas usan el mismo inventario. Se puede activar la compra automática, que se revisa cada tres segundos y reserva 20 monedas. La reposición manual puede utilizar esa reserva.
- Mejoras permite invertir conservando al menos 10 monedas. Jagua cuesta 560 y abre un muelle jugable en Mejoras y Tienda. Las partidas que ya tenían la sucursal conservan el acceso. Los viajes sustituyen al antiguo ingreso de 5 por venta. Personal permite contratar y pausar empleados. La dependienta atiende productos simples y combinados por 5 monedas por encargo. El técnico requiere taller o CNC y cobra 12 por trabajo. Al pausar al personal se termina el encargo en curso. Cada uno tiene su recorrido y pedido reservado.
- La partida se guarda en el navegador por origen. Al cambiar el dominio de la vista previa la anterior sigue en el dominio antiguo. Borrar los datos del sitio elimina la partida. El reinicio pide confirmación. Se leen las partidas anteriores del mismo origen.

## Qué cambia en 2.0

- Al llegar al mostrador, los pedidos del Market se cobran directamente. En accesorios, elige la pieza y el modelo Sol, Coral o Bahía. Cada unidad de una misma referencia en un pedido corresponde al mismo modelo. El taller pide diagnóstico, repuesto y sellado. En CNC centra la guía y graba dentro del intervalo indicado. Cada estación recién abierta tiene prioridad en las próximas llegadas.
- Con Tab y Enter puedes recorrer las opciones. El ajuste manual admite flechas o pasos de cinco puntos. Con movimiento reducido se activa automáticamente. El control verifica el encargo durante los primeros cuatro segundos. Puedes tomarte más tiempo sin perder clientes. Un acabado preciso añade 12, uno válido añade 5 y el kit suma otros 5. Si cancelas, conservas la bolsa. Al recargar durante un reto se reinicia ese ejercicio con el pedido reservado y sin cobro previo.
- En Pausa puedes ensayar los tres retos incluso antes de comprar máquinas. También puedes cambiar el volumen o silenciar los efectos sintetizados en el navegador. El primer gesto habilita el sonido. Si el navegador bloquea el audio puedes seguir jugando.
- El reloj y Ventas abren la Agenda. Consulta el evento de mañana, acepta el de hoy si te interesa y elige entre tres dificultades para la meta diaria. Reclama el premio antes del cierre. Cada día consecutivo añade 4 hasta un máximo de 20. En días pares, Beto propone más visitas con un objetivo de diez ventas o más paciencia. El apagón es opcional y requiere generador.
- En la Agenda también avanzan las historias de Lía, Ada y Beto. Se desbloquean dos uniformes y dos personajes para el personal contratado. Elige por empleado si atiende primero urgencias, pedidos de mayor precio o su especialidad.
- En Jagua, elige destino antes de cargar. Cada salida exige un manifiesto exacto y descuenta solo los excedentes del inventario ficticio. Puedes devolver la carga para elegir otra ruta. Tres salidas en el día dan 40 adicionales. La carga que no salió vuelve al almacén al cierre. Los cobros se registran en la caja diaria de forma separada del plus de calidad.

## Recursos y pruebas

Los SVG local y marble sirven de referencia para salon.webp y mostrador.webp. El plano lógico mide 400 × 440. Actualiza obstáculos y puntos de servicio en engine.ts al mover muebles. Los pies determinan la profundidad. Los WebP local0 a local7 son seis clientes y dos empleados. Los ocho cuadros stride se alternan para caminar de frente o de espaldas y se reflejan para caminar a la izquierda. Los clientes y empleados usan poses individuales con animación CSS.

Con Node 24 ejecuta `node scripts/tycoon-test.mjs`, `npm run lint` y `npm run build`. Con Chrome instalado y el servidor en 127.0.0.1:3431 ejecuta `node scripts/tycoon-browser.mjs`. Usa GAME_ORIGIN para indicar otra dirección. Las capturas quedan en la carpeta temporal. La emulación táctil no sustituye las pruebas en Safari iOS y Android físicos.

La semilla de los eventos es `20261229`. Cada bloque de ocho días contiene los ocho eventos sin repetir. Ejecuta también `node scripts/tycoon-season.mjs` y, con GAME_ORIGIN apuntando a la demo local, `node scripts/tycoon-journeys.mjs`. TYCOON_WIDTH permite repetir una sola anchura. El segundo guion usa contextos de Chrome independientes y una partida de prueba con saldo ficticio para alcanzar todas las zonas. Tras las interacciones manuales automatizadas acelera el reloj de juego en el navegador para completar las tres jornadas. El guion de motor prueba además la progresión normal desde 100 monedas.

## Verificación 2.0 del 29 de diciembre de 2026

Dos simulaciones de 100 días con semilla 20261229 verificaron el saldo al cierre y el inventario. La primera registró 2.918 ventas, 80 abandonos y 103.497 monedas finales. La segunda alternó dificultades, prioridades y decisiones, con 2.904 ventas, 132 abandonos, 88 eventos conseguidos, 50 metas cobradas y 114.891 monedas finales. Los ocho tipos de evento tuvieron además casos individuales. En otra simulación desde 100 monedas, con compra automática, sin contratar y resolviendo los trabajos con calidad básica, se abrieron taller, CNC y Jagua tras 3, 8 y 21 ventas respectivamente. No son umbrales obligatorios.

En Chrome, la prueba guiada verificó la primera venta, la funda Coral, el pedido doble, la recarga y la conservación de la partida tras practicar. Para los tres días siguientes se usaron 3.000 monedas ficticias y tres encargos preparados en un contexto nuevo. Se probó el ensayo CNC, el diagnóstico equivocado y el reintento, la recarga en el taller, la alineación manual, la mica Bahía, tres despachos, la contratación y sus prioridades, la pausa y el silencio persistente. Los tres eventos se completaron en cada anchura. Cada celda indica ventas y abandonos.

| Chrome | Envío masivo | Calor en el Prado | Apagón con generador |
| --- | --- | --- | --- |
| 320 × 568 táctil | 29 / 0 | 26 / 0 | 28 / 1 |
| 390 × 844 táctil y movimiento reducido | 27 / 0 | 26 / 1 | 31 / 0 |
| 1280 × 850 teclado | 27 / 1 | 27 / 1 | 24 / 1 |

Las diferencias dependen del instante de cada gesto. Se midieron 60 callbacks de animación por segundo en muestras de 1,5 segundos antes de acelerar el reloj. Se verificó la generación de audio con Web Audio y el silencio mediante el recuento de osciladores. No se midió la salida acústica de dispositivos físicos.

Se corrigieron la acumulación de premios simultáneos, la clasificación del plus de calidad como ingreso de sucursal, el cierre de jornada durante un reto, el solapamiento de controles a 320 px, el foco de fondo en diálogos y el color del uniforme fuera del torso.

## Vista previa y reversión

La rama feature/arca-tycoon desactiva la publicación automática. Tras compilar, ejecuta `node scripts/tycoon-preview.mjs` con el proyecto Vercel vinculado. Desde el directorio que imprime usa `vercel deploy --prebuilt` para preview con el SHA como metadato. Solo se incluyen HTML, archivos de cliente y recursos gráficos. No promover a producción.

Para volver a la versión anterior conserva su URL de vista previa o revierte los commits posteriores a 4e80253 en orden inverso sobre la rama de trabajo.
