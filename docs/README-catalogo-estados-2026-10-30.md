# Texto del catálogo y un único estado por producto — 30/10/2026

El texto de portada abarca las categorías de la web: pantallas, baterías, repuestos, accesorios y herramientas. Explica que el cliente puede buscar por modelo o marca, comparar calidades y consultar disponibilidad por WhatsApp. El encabezado breve y el mensaje general del enlace de contacto se ajustan al mismo alcance.

## Etiquetas de estado

Cada producto muestra como máximo una etiqueta de estado, tanto en Cuadrícula como en Lista, con esta prioridad:

1. MÁS VENDIDO.
2. NUEVO INGRESO.
3. BAJO STOCK.

Ejemplos: un producto nuevo con pocas unidades muestra solo NUEVO INGRESO. Un producto más vendido con pocas unidades muestra solo MÁS VENDIDO. Si reúne las tres condiciones, muestra solo MÁS VENDIDO. Si no cumple ninguna condición, no se añade una etiqueta de estado.

Se conservan los catorce días de vigencia de Nuevo ingreso, el umbral de una o dos unidades para Bajo stock y la exclusión de agotados, fechas futuras y fechas inválidas de las promociones correspondientes. Los datos de stock y popularidad no se modifican; se decide qué etiqueta presentar. Las etiquetas de marca y calidad se conservan.

La selección se realiza en una única función compartida por las tarjetas y la tabla, para evitar diferencias entre las vistas.

## Verificación

La regresión recorre todas las combinaciones de popularidad y antigüedad para stock de cero, una, dos y tres unidades. Comprueba que se muestre como máximo un estado y que se respete su prioridad. Se mantienen las pruebas de fechas inválidas, límites de antigüedad y productos agotados.
