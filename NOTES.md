## v2.5.0 - 2026-12-07

### Funcionalidades

- **monitoreo:** ✨ mostrar quién pidió la corrida y nombres de empresa completos (0fe7b8d)
- **leads:** ✨ pantalla de leads de plataforma y alta guiada desde un lead (75b2f59)
- **panel:** ✨ alta guiada de empresas y plantillas de plataforma (P7) (eaa7dfb)
- **panel:** ✨ monitor de procesos por empresa, pausas y corrida manual (O2–O4) (12b195f)
- **pagos:** ✨ enlace de pago, saldo de la reserva, aviso de la cuenta de MP, correos con problemas y «No pude entregar» en v3 (e612289)
- **auth:** ✨ sesión única en el panel (X-Session-Id y salida por sesión reemplazada) (b9e6d35)
- **plataforma:** ✨ suspender, reactivar y pasar a prueba empresas con motivo, historial y aviso de empresa suspendida (6b282a7)
- **panel:** ✨ pantalla de choferes y administradores dados de baja con su restauración (56a53ae)
- **panel:** ✨ veto de clientes, deshacer la baja de choferes y admins y mensajes de tope y restauración (1611644)
- **auth:** ✨ el login abre la sesión en la API y el logout la cierra (1d67b54)

### Correcciones

- **modulos:** 🐛 no entrar en bucle si la consulta de módulos falla (4f9597e)
- **panel:** 🐛 zonas de cobertura, choferes y opciones de asignación del chat por la API v3 (f803180)
- **panel:** 🐛 listado y exporte de pedidos por la v3 de la API (8fec989)
- **panel:** 🐛 filtro esperando al admin, homónimos al asignar, topes de zonas y casillas que no se achican (714d8f8)
- **dev:** 🐛 descubrir todas las dependencias al arrancar Vite (359a13b)
- **configuracion:** 🐛 el vencimiento de pedidos de Mercado Pago se configura en múltiplos de 5 minutos (0dd466d)
- **panel:** 🐛 Content-Security-Policy del hosting y métricas del chat sin desborde a 320 px (adc1c81)
- **panel:** 🐛 error de clientes ante 403 en el alta telefónica, casilla sin achicarse, tabla oculta de métricas sin desborde y tests con reloj fijo (2725cc3)

### Mejoras internas

- **menu:** «Stock, Garrafas y envases» en una sola sección del menú (362274f)

### Mantenimiento

- **mensajes:** ✅ fijar el reloj de las marcas de espera (0b943c9)
- **release:** version 2.5.0 [skip ci] (cf6fc07)

