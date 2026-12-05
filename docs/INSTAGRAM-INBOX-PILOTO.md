# Robos MDP — piloto Instagram → feed y mapa

Estado: fase 1, recepción privada. No activar en producción todavía. No publica ni responde mensajes. No descarga imágenes: las URLs de adjuntos pueden caducar.

## Configuración del piloto
- Crear/configurar aplicación Meta con Instagram Login y cuenta profesional de Robos MDP. Conceder instagram_business_basic, instagram_business_manage_messages y, para la fase de publicación, instagram_business_content_publishing. Comprobar acceso estándar/avanzado y revisión según el caso.
- En Netlify configurar exclusivamente como secretos de servidor INSTAGRAM_APP_SECRET, INSTAGRAM_WEBHOOK_VERIFY_TOKEN, INSTAGRAM_ACCOUNT_ID y FIREBASE_SERVICE_ACCOUNT; activar INSTAGRAM_INBOX_ENABLED=true únicamente en entorno de pruebas.
- Registrar callback /api/instagram-webhook y suscribir evento messages, incluida la suscripción de la cuenta. Probar con cuenta autorizada.
- Verificar que ninguna regla de Firestore permite acceso cliente a instagram_inbox_private. Configurar TTL sobre expiresAt antes de activar con datos reales; TTL no se aplica automáticamente. Revisar aviso de privacidad, eliminación de datos y política de Meta.
- Ejecutar node --test scripts/test-instagram-inbox.mjs. Probar webhook firmado, reenvío del mismo mid, destinatario incorrecto y foto. Confirmar persistencia con Firebase de pruebas.

## Fase 2 — flujo editorial
- Agrupar mensajes por conversación e incidente; pedir autorización para publicar y datos faltantes. Separar remitente de información pública. Usar ubicación, fecha/hora y categoría confirmadas, no inferir hechos como verificados.
- Descargar imágenes en almacenamiento privado con límites, validación de contenido y restricciones de red; retirar metadatos y ocultar información personal antes de generar una copia pública. No enviar URLs privadas a servicios externos.
- Bandeja de revisión, borrador editable y aprobación por administrador. Enrutamiento: Instagram/Facebook (si se autoriza también la página), mapa solo para reportes geolocalizables que correspondan. Nunca copiar acusaciones, datos privados o imágenes sensibles sin revisión.
- Verificar el esquema y colección exacta que lee el mapa. Buscar coincidencias existentes por categoría, proximidad geográfica, ventana temporal y descripción normalizada; no usar solo el ID del DM, ya que el mismo hecho puede haber sido cargado por web. Coincidencias ambiguas requieren revisión.
- Identificador interno de incidente y registro separado de estados por destino: pendiente, aprobado, enviando, publicado, error, resultado incierto. Guardar ID del reporte web e ID de media de Instagram/Facebook. Reconciliar resultados inciertos antes de reintentar; evitar doble publicación incluso ante fallas parciales.
- Meta: crear contenedor con imagen JPEG aprobada y accesible para Meta, publicar contenedor y guardar ID de media. Si se incorpora Facebook, verificar permisos de página y publicar por separado. No marcar publicado sin confirmación.
- Prueba de extremo a extremo: mismo hecho ya presente en mapa, nuevo hecho, falta ubicación, foto sin autorización, reintento y error de Meta. No habilitar automatización real hasta superar estas pruebas.
