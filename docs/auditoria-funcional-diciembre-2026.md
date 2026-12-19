# Auditoría funcional de diciembre de 2026

## Plan y alcance

1. Contrastar el commit local, la rama remota y el despliegue que atiende el dominio. Los tres partían de `8e63943`.
2. Inventariar las pantallas y los métodos HTTP desde el código. Ejecutar las pruebas unitarias, las transacciones en bases temporales y los recorridos de navegador sobre una compilación de producción.
3. Medir el catálogo publicado desde un navegador con caché vacía. Reproducir los fallos de lógica con datos sintéticos, corregirlos y conservar pruebas de regresión.
4. Verificar la compilación final, subir los cambios a `main` y contrastar el commit con el despliegue que sirve el dominio público.

## Cobertura

La matriz generada encontró 14 páginas, 32 rutas de API y 52 métodos HTTP. La prueba de contrato ejercita los 52 métodos en el servidor de QA y verifica el estado y las cabeceras esperados. Los recorridos funcionales se comprueban aparte con sesión y datos temporales.

| Área | Comprobaciones |
| --- | --- |
| Catálogo y acceso | Búsqueda, resultados vacíos, restablecimiento de filtros, lectura del respaldo al perder la conexión, reintento, acceso directo al panel y cierre de sesión. |
| Administración e inventario | Importación desde un archivo Excel, stock, edición, ocultos, duplicados, fusión y recuperación tras perder una respuesta. |
| Ventas y caja | Registro, descuento de unidades, concurrencia, devoluciones, deuda, cálculo USD/CUP y recuperación sin duplicar ventas ni movimientos. |
| Etiquetas | Borradores, etiquetas manuales, conservación al recargar, teclado y cantidades. |
| IA, seguimiento y WhatsApp | Carga de las pantallas, contratos y lógica con datos sintéticos. Las integraciones de CI cubren campañas, conversaciones, OCR y recuperación. |
| Usabilidad | Las 14 pantallas a 320, 390, 768 y 1440 px. Comprobación automática de accesibilidad de las páginas y de cuatro diálogos de inventario. |

La [matriz de acciones](qa-2026-11-23/acciones.md) detalla la lógica de cada área y distingue los proveedores simulados. El [flujo de calidad](../.github/workflows/quality.yml) genera el inventario de rutas, resultados HTTP y resultados del navegador para el commit que se comprueba.

## Hallazgos corregidos

- Excel podía convertir `1.23.4,50` en 1234,50 y `1 2` en 12. La importación verifica ahora la posición de los separadores antes de convertir. Conserva formatos como `1.234,50` y `1,234.50`.
- Al importar una hoja con precio USD seguido de precio CUP, el último encabezado podía sustituir al primero. El importador da prioridad al precio USD y muestra un error si la única columna de precio declarada está en CUP. La prueba abre el formulario, carga una hoja con un error en la segunda fila de productos, verifica que ninguna fila se guardó, corrige el archivo y comprueba ambos precios y existencias. [Prueba de importación](../scripts/e2e/workflows.spec.ts)
- Dos capturas de navegador se guardaban en la carpeta de una auditoría anterior. Ahora se escriben en los resultados de la ejecución y se conserva la evidencia histórica.

## Rendimiento del catálogo publicado

Tres navegaciones por tamaño en Chrome desde la misma PC, cada una con contexto nuevo, sin limitación artificial de red y con 133 productos. Se bloquearon las peticiones de escritura para evitar contabilizar visitas de prueba. La tabla muestra medianas. El tiempo hasta el producto incluye la lectura de datos, el renderizado y la observación del navegador. La búsqueda mide desde la entrada automatizada hasta que aparece el estado sin coincidencias.

| Ancho | Primer byte del HTML | Primer contenido visible | Primer producto visible | Búsqueda sin coincidencias |
| --- | ---: | ---: | ---: | ---: |
| 390 px | 126 ms | 1,50 s | 3,48 s | 253 ms |
| 1440 px | 127 ms | 1,32 s | 4,13 s | 570 ms |

Las seis cargas devolvieron HTTP 200 y terminaron sin excepciones de página. El catálogo requirió 126 kB de JavaScript inicial según Next.js. La espera principal observada estuvo entre la llegada del HTML y la aparición de los productos. Estos valores dependen del equipo, la red y la carga concurrente. La experiencia en teléfonos físicos y redes móviles requiere mediciones de campo.

## Excel, IA y consumo de Vercel

El archivo que descarga el panel tiene cuatro pestañas, en el orden de las categorías del catálogo: **Pantallas**, **Baterías**, **Repuestos** y **Accesorios y herramientas**. Cada pestaña agrupa sus productos por marca. La prueba de navegador importa referencias de las cuatro categorías, descarga el archivo, comprueba sus hojas y vuelve a importarlo. También comprueba que un error en la última hoja impide guardar las anteriores. Se mantiene la lectura de los libros históricos de una sola hoja.

El administrador web y el administrador de WhatsApp pasan por el mismo servicio de IA. El contexto de búsqueda ahora se reconstruye a partir de lo que dijo el usuario. Esto permite cambiar de pieza, corregir el modelo y hacer preguntas de seguimiento. Los clientes pueden comparar las opciones disponibles por precio. Si piden una recomendación sin indicar un criterio, el asistente puede mostrar las opciones verificadas y preguntar qué prefieren. Se mantienen los permisos de cada rol y las confirmaciones de operaciones.

Vercel Observability registró **9.162 invocaciones** a `/api/whatsapp/bridge` entre las 00:00 UTC del 18 y del 19 de diciembre de 2026. La función acumuló 162,23 segundos de CPU activa y 0,244 GB·h de duración durante ese intervalo. Estas métricas agrupan las acciones de la ruta. El histórico disponible no separa las llamadas de preparación vacías ni identifica el cargo de una factura anterior.

La versión nueva del puente usa la respuesta de su consulta habitual para saber si hay mensajes que preparar o reintentos vencidos. Cuando la cola está vacía, omite las solicitudes adicionales de preparación. Los clientes anteriores siguen siendo compatibles. La mejora del puente local entra en vigor cuando el proceso cargue su versión nueva. El servidor también evita entrar al planificador si un cliente anterior solicita preparar una cola vacía.

Con una conversación abierta y la pestaña visible, los intervalos anteriores de contactos, salud y detalle sumaban hasta 1.650 lecturas periódicas por hora. Los actuales suman hasta 750 por hora en régimen estable, antes de descontar el tiempo que tarda cada respuesta. Las acciones del operador y la vuelta a la pestaña pueden añadir lecturas. La comprobación usa un reloj simulado para constatar que no se solapan los sondeos de un mismo recurso y que una pestaña oculta deja de programar lecturas. El ahorro en créditos dependerá de las métricas posteriores de Vercel.

## Límites de la verificación con equipos y proveedores

Las escrituras funcionales usaron datos ficticios. La entrega real de WhatsApp, la impresión en papel, el arqueo físico y la calidad de respuestas de una cuenta de IA real requieren validación con sus respectivos equipos o proveedores. El acceso a una pantalla y su comprobación automática de accesibilidad cubren una parte de la experiencia del usuario.
