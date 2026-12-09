# Fuentes editoriales del blog

- Portada eventos: foto original LC-CONT-009, 17/11/2026, `LC_2026-11-17_ensaladas_pollo_grille_original_01.jpg`, Google Drive La Colorada OS, archivo `19t9iHr_Zdo67Nqus-5ZsqshfduS7iYq_`. Foto de cocina, no se atribuye a evento específico. Recorte visual CSS. No se utilizó portada generada.
- Referencia Colegio San Andrés: Lucho informó a Matías el 01/12/2026 que realizó eventos para el colegio con más de 1.100 empanadas. No consta si fueron para un único evento. Referencias UAR, Pfizer y Glow Up confirmadas por el usuario. Logos pendientes de autorización; no se incluyen.
- Precios: carta digital como fuente vigente; sin precios duplicados en el blog.

## Actualización Blog 2.0 — 01/12/2026 · ChatGPT

Portada temporal aprobada por Matías: `public/images/blog/eventos-oficinas-ilustracion.webp`, recuperada del ZIP entregado. Incluye pie visible «Imagen ilustrativa generada con IA» en todos sus usos. No representa un evento real. La foto original anterior permanece conservada. Reemplazo por foto aprobada del 26/11 pendiente.

`vite/blog.ts` mantiene fuente editorial compartida para RSS, metadatos y sitemap; fechas editoriales fijas del 01/12/2026, nunca fecha de build. Bloque compartido de siete especialidades en las tres páginas. CTA comerciales a home (`#menu` o `#ubicacion`); contactos del footer conservados. No duplica precios ni carrito. Blog, BlogPosting y BreadcrumbList identifican el mismo restaurante canónico.

Search Console se sigue en #107; el sitemap publicado no acredita envío o indexación. Nuevo alcance y evidencia: #128.

En la home completa, el bloque editorial aparece después de ubicación y antes del pie. El build genera los enlaces desde BLOG_ARTICLES en el HTML inicial. El título de la sección lleva al blog y cada foto y titular a su nota.

Los dos recorridos comerciales llevan a #menu y #ubicacion al montar la home. El blog genera su HTML completo y carga la medición existente sólo en producción. GA4 registra page_view por ruta y blog_cta_click con blog_path y destination_section. Un clic expresa intención; la confirmación del local ocurre por WhatsApp. Matías confirmó el primer piso del Local 15.

La foto real LC-CONT-009 acompaña la descripción de las comidas en el artículo de eventos. El caso Colegio San Andrés conserva su atribución independiente.

## Actualización de imagen — 09/12/2026

Se reemplaza exclusivamente la foto interior de la mesada del artículo de eventos por `public/images/blog/ensaladas-eventos-ilustracion.webp`, imagen generada con IA y aprobada por Matías. WebP de 1200 × 900, 232650 bytes. Se conserva la foto original en el repositorio y se identifica la nueva como ilustrativa. No representa un pedido real específico.

### Ajuste de pies de imagen — 09/12/2026

A pedido de Matías se simplifican los pies públicos: se describen como propuestas de menú, sin atribuir las imágenes ilustrativas a un pedido real. La procedencia generativa permanece registrada en esta documentación.

## Carrusel de referencias — 09/12/2026

- UAR, Pfizer, Glow Up y Colegio San Andrés: referencias previamente confirmadas; no implican patrocinio ni convenio.
- Logos: pendientes de autorización, sin descargar ni publicar activos de terceros. El componente CLIENT_REFERENCES admite un logo local autorizado y conserva el nombre visible. Identificar exactamente Glow Up y confirmar el colegio antes de usar marcas.
- Fuentes para verificar identidad: https://uar.com.ar/identidad/ ; https://www.pfizer.com/newsroom/media-assets ; https://www.pfizer.com/contact/faqs (solicita permiso escrito para nombre/logo/materiales); https://www.sanandres.esc.edu.ar/es/inicio/ (posible correspondencia, pendiente de confirmación).
- Carrusel continuo de dos grupos, copia oculta a lectores de pantalla, control de pausa que muestra todos los clientes, pausa por foco/hover y alternativa estática con movimiento reducido. No usa librerías ni servicios externos.

- Alta de clientes: añadir una entrada a CLIENT_REFERENCES en vite/blog.ts con nombre y descripción confirmados; logo opcional local y autorizado. El número de tarjetas, el ancho de la pista y la duración se calculan automáticamente. Verificar visualmente y ejecutar npm run verify antes de publicar.

### Referencias visuales de marcas (solo preview)
- UAR: https://uar.com.ar/wp-content/uploads/MarcaUAR-horizontal.svg, identidad institucional de 2023. El acceso directo al archivo no pudo comprobarse desde Chat.
- Pfizer: https://www.pfizer.com/newsroom/media-assets; PNG oficial https://cdn.pfizer.com/pfizercom/2022-10/Pfizer_Logo_Color_CMYK.png?VersionId=euIQ5u7tJjpA.dcVR34JXJznPstmylMj. Pfizer solicita autorización escrita para uso de su marca. No activar el logo en producción hasta verificar permisos.
- Glow Up y Colegio San Andrés: identidad exacta pendiente. Monogramas neutros como alternativa temporal, no logos recreados.
- Las referencias externas solo se renderizan en preview noindex; producción mantiene nombres hasta contar con archivos locales y permisos. Preview no equivale a acceso privado.
