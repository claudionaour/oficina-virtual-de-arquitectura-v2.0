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
- Las solicitudes quedan pendientes. Flow y Khipu son preferencias. Para cobrar falta integrar una pasarela, verificar el pago desde el servidor y activar el plan mediante un proceso autorizado. Los visitantes ven sus nuevas solicitudes durante la sesión. El historial general y las preferencias se reservan al administrador. WhatsApp abre el selector de destinatario.
- npm test usa una carpeta temporal y comprueba la API local. No requiere pagos reales ni acceso a la base de producción.

## Despliegue en Vercel

Usa la raíz del proyecto con Node 24. vercel.json configura Vite y redirige las rutas /api a la función de api/index.ts. start.ts se usa solo al ejecutar el servidor independiente.

En las variables privadas de Vercel configura FIREBASE_SERVICE_ACCOUNT_JSON con el JSON de una cuenta de servicio del proyecto indicado en firebase-applet-config.json y permisos mínimos de lectura y escritura en la base Firestore indicada por firestoreDatabaseId. Nunca uses el prefijo VITE_ ni guardes el secreto en Git. Vuelve a desplegar tras configurar las variables. Sin esta configuración las solicitudes y consultas devuelven 503. No se migran automáticamente los archivos JSON locales.

El servidor usa officeQuotes, officeSettings, officeInquiries y officeEvents. Mantén el acceso directo de clientes denegado en esas colecciones. Agrega el dominio de producción en Firebase Authentication. Configura GEMINI_API_KEY para IA y RESEND_API_KEY con NOTIFY_FROM_EMAIL para correo. Comprueba /api/health y prueba una solicitud desde el formulario antes de difundir el enlace. La respuesta de salud solo verifica que el servidor responde.
