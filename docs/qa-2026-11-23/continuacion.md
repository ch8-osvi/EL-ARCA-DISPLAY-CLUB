# Continuación del 23/11/2026

La comparación con producción quedó completada y la versión local consolidada fue verificada. No se publicó ni se enviaron mensajes reales.

## Cambios y evidencia

- Se recuperaron 203 archivos completos del despliegue vigente; cada uno se verificó contra el manifiesto. [Consolidación y decisiones](consolidacion.md).
- Se integraron los detalles de etiquetas que faltaban: selección de texto libre desde el buscador mediante teclado y conservación de saltos de línea. Se mantuvieron los borradores y las protecciones de cantidades.
- Duplicados y ocultos conservan los errores hasta resolverlos o descartarlos. Las escrituras tienen plazo máximo; una respuesta perdida bloquea repetir la acción hasta comprobar su resultado. Las fusiones preservan las unidades y no se ejecutan otra vez desde una pantalla desactualizada.
- Una prueba con Tesseract real detectó que los bordes de una tabla se leían como barras dentro del modelo o la calidad. Se eliminan únicamente columnas continuas en el borde del recorte y las líneas horizontales detectadas. La regresión verifica PNG y JPEG comprimido, conservando modelos, marcas, marco, precios y regiones de evidencia. [OCR local](ocr-local.json), [captura sintética](captura-ocr-sintetica.png).
- TypeScript excluye respaldos y resultados QA de su compilación. Las comprobaciones de navegador y OCR se incorporaron a la verificación automática.

## Resultado

- 217 pruebas unitarias y 94 de navegador aprobadas, sin fallos ni omisiones.
- TypeScript y compilación de producción aprobados.
- Se mantienen las seis integraciones de negocio verificadas en bases aisladas; se añade OCR real local sin llamadas externas.
- 14 pantallas en 320/390/768/1440 px; contrato de acceso de 52 métodos HTTP en 32 rutas.
- [Resultados detallados](resultados.json), [navegador](navegador.json), [rutas](rutas.md) y [matriz por acción](acciones.md).

## Pendientes

La rotación coordinada de la credencial histórica sigue preparada para una etapa acordada. El entorno local no tiene configuración completa de almacenamiento S3 de pruebas; el recorrido real de fotos aún no se da por aprobado. También quedan IA/mensajería reales con destinatarios acordados, Safari/iPhone, impresoras y papel, ejecución de CI remoto y posterior publicación con reversión. La prueba OCR usa tablas ficticias legibles y no sustituye la revisión de capturas representativas del negocio.

## Repetición

Además de los comandos del [informe principal](../implementacion-2026-11-22.md):

```powershell
node scripts/verify-competition-ocr.cjs
npm run test:e2e
node scripts/audit-route-matrix.cjs docs/qa-2026-11-23
```

Los respaldos, fuentes descargadas, diferencias y registros completos permanecen en `scratch/implementation-2026-11-23-followup` y `scratch/implementation-2026-11-22`, excluidos del despliegue. No se cambió el historial de Git.
