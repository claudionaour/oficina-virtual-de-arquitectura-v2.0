# Oficina Virtual de Arquitectura

Revisión sobre el commit 447def7. Usa Node.js 24 y npm. El archivo package-lock.json corresponde a esta versión. El bloqueo de Bun del proyecto original no está actualizado.

## Inicio local

Ejecuta desde la carpeta del proyecto.

```sh
npm ci
npm run lint
npm test
npm run build
npm run dev
```

Abre http://127.0.0.1:3000. Para servir la compilación en Linux usa `NODE_ENV=production npm start`. El servidor Express es necesario para guardar solicitudes. Alojar solo dist en un sitio estático deja la API fuera de servicio.

## Antes de publicar

- Verifica el proyecto de firebase-applet-config.json, los dominios autorizados y el inicio de sesión de Google. La API valida el token de Firebase del administrador con correo verificado. Si cambias la cuenta, actualiza server.ts, src/lib/firebase.ts y firestore.rules en conjunto.
- Prueba firestore.rules en el emulador y publica esas reglas en la base correspondiente. El ZIP no cambia Firebase. Evita usar DRAFT_firestore.rules. Revisa los planes y pagos anteriores porque pueden provenir de simulaciones.
- Define OFICINA_DATA_DIR en una carpeta privada y persistente fuera del sitio web. El valor local por defecto es data. Conserva copias de seguridad. Usa una sola instancia mientras los registros dependan de archivos JSON.
- Configura HTTPS, límites de uso de la API y las claves de IA y correo en el servidor antes de abrir el sitio al público. No incluyas claves privadas en el código.

## Producción

Vercel compila la interfaz y dirige /api a api/index.ts. La instalación de producción usa Vercel Blob privado con BLOB_STORE_ID y OIDC para solicitudes, consultas, preferencias, órdenes y avisos. Firebase Authentication y la base Firestore indicada en firebase-applet-config.json gestionan usuarios y diseños. Publica firestore.rules solo en esa base. No agregues FIREBASE_SERVICE_ACCOUNT_JSON en esta instalación porque seleccionaría un almacén distinto sin migrar datos y deshabilitaría el flujo de pago de Blob.

### Flow

Configura FLOW_API_KEY y FLOW_SECRET_KEY de producción como variables sensibles solo para Production y vuelve a desplegar. No uses VITE_ para secretos. El botón aparece al terminar una solicitud con la cuenta Google verificada y el mismo correo del solicitante. /api/flow/available muestra si están configuradas las variables, sin validar su contenido.

El servidor calcula el importe, crea la orden en Flow y consulta payment/getStatus desde /api/flow/confirm y /api/flow/return. El dominio de retorno está fijado en flow.ts. La aplicación solo acepta pagos confirmados en CLP que coinciden con la orden almacenada y el monto. La revisión y asignación del plan se hacen manualmente en Administración. No hay renovación automática ni reembolsos automáticos. npm test incluye simulación de Flow sin dinero real. Verifica primero con credenciales y entorno de pruebas separados antes de ofrecer pagos reales.

### IA y correo

GEMINI_API_KEY permite usar Gemini directamente. Sin esa variable, la aplicación intenta usar Vercel AI Gateway para usuarios verificados. PLAN_MODEL y RENDER_MODEL permiten seleccionar modelos del proveedor correspondiente. Sin proveedor quedan disponibles los ajustes básicos por texto. RESEND_API_KEY y NOTIFY_FROM_EMAIL permiten avisos con remitente verificado. Preparar correo abre el cliente local sin enviar mensajes.

Las pruebas locales se ejecutan con npm test. No utilizan los fondos ni los registros de la cuenta de producción.
