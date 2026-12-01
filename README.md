# SpotGo Administration Web App

Aplicación web administrativa de **SpotGo** para el rol **SuperAdmin**, desarrollada con
**Angular + TypeScript + Angular Material** y pensada para desplegarse como **Static Site en Render**.

Permite al SuperAdmin registrar clientes B2B (*Tenants*), provisionar cuentas de Parking Admin,
revisar la auditoría de acceso y consultar la facturación B2B. No existe registro público:
todas las cuentas se crean internamente desde esta consola.

> **Estado:** las **6 partes** del plan están entregadas (100 %). La navegación de la app lista
> todos los módulos disponibles. Ver [Roadmap](#roadmap).

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| Framework | Angular **20** (standalone components, signals, `OnPush`) |
| Lenguaje | TypeScript en modo **strict** |
| UI | Angular Material **20** + CDK (tema oscuro propio SpotGo) |
| Estilos | SCSS, guía de estilo oficial de Angular/TypeScript y convenciones de Material |
| HTTP | `HttpClient` + interceptor; datos sembrados (mock) o backend real según `environment.ts` |
| Pruebas | Karma + Jasmine |

---

## Requisitos previos

- **Node.js** `^20.19.0` o `^22.12.0` (revisado en `package.json → engines`)
- **npm** 10 o superior (se instala junto con Node)
- Un navegador moderno con acceso a internet (se cargan **Plus Jakarta Sans** y
  **Material Icons** desde Google Fonts)

Comprueba las versiones con:

```bash
node -v
npm -v
```

---

## Instalación y ejecución

```bash
# 1. Clonar el repositorio
git clone https://github.com/yachiqo-upc/spotgo-admin-web-app.git
cd spotgo-admin-web-app

# 2. Instalar dependencias
npm install

# 3. Levantar el servidor de desarrollo (recarga en vivo)
npm start
```

Abre <http://localhost:4200> en el navegador.

### Otros comandos

| Comando | Qué hace |
| --- | --- |
| `npm start` | Servidor de desarrollo en `http://localhost:4200` |
| `npm run build` | Build de producción en `dist/spotgo-admin-web-app/browser` |
| `npm run watch` | Build de desarrollo en modo *watch* (sin optimizar) |
| `npm test` | Ejecuta los tests unitarios en modo watch (Karma + Jasmine, requiere Google Chrome) |
| `npm run test:ci` | Ejecuta los tests una sola vez en Chrome Headless (para CI, sin watch) |
| `npm run lint` | Analiza el código con ESLint 9 + angular-eslint (ver [Calidad](#calidad-tests-lint-y-accesibilidad--parte-6)) |
| `npm run ng -- <args>` | Ejecuta cualquier subcomando de Angular CLI, p. ej. `npm run ng -- generate component features/tenants/tenant-list` |

Para ver el build de producción en local:

```bash
npm run build
npx serve dist/spotgo-admin-web-app/browser
```

---

## Conexión local al backend

1. Levanta `spotgo-backend` en el puerto 8080 con PostgreSQL. Sigue la sección de configuración
   de su README para crear el primer SuperAdmin. Para una prueba aislada, usa una base local
   dedicada con el perfil `production` y los parámetros de PostgreSQL y bootstrap de ese perfil.
2. Ejecuta `npm ci` y `npm start`. Abre `http://localhost:4200` e inicia sesión con el SuperAdmin.
   El servidor de Angular reenvía `/api/v1` a `http://127.0.0.1:8080` con `proxy.conf.json`.
3. El alta de clientes y Parking Admins utiliza el proveedor de correo configurado en el backend.
   Para pruebas locales, `RESEND_API_URL` puede apuntar a un receptor de pruebas y el backend
   requiere también `RESEND_API_KEY` y `APP_PASSWORD_RESET_FROM_EMAIL`.

Para una demo con datos en memoria, cambia `useMockApi` a `true` en
`src/environments/environment.ts`. El proxy de Angular se aplica durante `npm start`. En un
servidor estático, configura el reenvío de `/api/v1` o define el origen de la API en `apiBaseUrl`.

---


## Acceso (Parte 2)

Al abrir la app sin sesión iniciada se redirige a `/sign-in`. Solo cuentas con rol
`SUPER_ADMIN` pueden entrar; los demás roles se rechazan con el mensaje
*"This console only accepts SuperAdmin accounts"*.

Con el mock activo (`useMockApi: true`) la pantalla muestra la lista de cuentas sembradas.
Credenciales de demo:

| Rol | Email | Contraseña |
| --- | --- | --- |
| `SUPER_ADMIN` | `superadmin@spotgo.pe` | `SpotGo2026!` |
| `SUPER_ADMIN` | `ops.admin@spotgo.pe` | `SpotGo2026!` |
| `PARKING_ADMIN` (demo de rechazo) | `ana.parking@spotgo.pe` | `Parking2026!` |
| `DRIVER` (demo de rechazo) | `juan.driver@spotgo.pe` | `Driver2026!` |

Comportamiento emulado:

- `POST /authentication/sign-in` → `200 {accessToken, refreshToken, refreshExpiresAt, role}`,
  `400` si falta algún campo y `401` si las credenciales o el estado no son válidos
  (una cuenta `SUSPENDED`/`PENDING` no entra), igual que el contrato real.
- `POST /authentication/refresh` → rota el par de tokens (access 15 min, refresh 7 días).
  Las peticiones concurrentes comparten una sola renovación.
- `POST /authentication/sign-out` → invalida el access token actual.
- `GET /accounts/me` y `GET /accounts/me/role` → perfil y asignación de rol del token.
- El interceptor añade `Authorization: Bearer …` a las rutas protegidas y renueva la sesión
  una sola vez ante un `401`.
- La sesión se guarda en `localStorage` (`spotgo.admin.session`) y sobrevive a recargas;
  la salida la limpia. El guard `authGuard` protege todas las rutas bajo el shell.

Los mocks viven en el bundle solo como cualquier otro módulo; para eliminarlos del todo
basta con `useMockApi: false` (el código se puede purgar en build de producción).

---

## Tenants y onboarding (Parte 3 · US14)

Rutas bajo el shell (requieren sesión de SuperAdmin):

| Ruta | Pantalla |
| --- | --- |
| `/tenants` | Lista de clientes B2B: búsqueda por nombre/dirección/UUID y filtro por `ACTIVE`/`SUSPENDED` |
| Modal **Register client** | Wizard de 4 pasos: empresa → Parking Facility → Parking Admin → confirmación |
| `/tenants/{tenantId}` | Detalle: empresa, facility (dirección + coordenadas), contacto y `rules` JSONB; acciones **Edit**, **Suspend / Activate** (con confirmación) y **Add Parking Admin** (solo si el Tenant está activo; abre el modal con el Tenant preseleccionado) |
| `/tenants/{tenantId}/edit` | Edición de empresa, contacto, facility y *operating rules* (tarifa, tolerancia, retención, reglas de convivencia) |

Endpoints del contrato usados:

| Endpoint | Uso en la app |
| --- | --- |
| `GET /api/v1/tenants` | Lista |
| `GET /api/v1/tenants/{tenantId}` | Detalle |
| `POST /api/v1/tenants/onboard` | Confirmación del wizard (alta atómica US14) |
| `PUT /api/v1/tenants/{tenantId}` | Edición de datos/rules y cambio de estado `ACTIVE` ⇄ `SUSPENDED` (el contrato no define un endpoint de estado propio: se reenvía el Tenant completo con el nuevo `status`) |
| `POST /api/v1/tenants` | Disponible en el servicio y en el mock (la UI usa `onboard`) |

El alta envía `{tenant, parkingAdmin}`. El backend devuelve `tenant`, `parkingAdmin`,
`roleAssignment` y `profile` después de aceptar el correo de invitación. Si el proveedor
de correo falla, el backend revierte el alta y devuelve `503`.

Escenarios US14 cubiertos:

1. **Registro correcto** → el wizard envía todo en una sola petición y muestra el aviso de
   invitación enviada en la página de detalle.
2. **Falta información obligatoria** → cada paso valida sus campos; la confirmación queda
   deshabilitada y el mock devuelve `400 VALIDATION_ERROR` sin crear nada.
3. **Autorregistro rechazado** → no existe pantalla de registro de Parking Admin en la app.

---

## Cuentas, roles y auditoría (Parte 4 · US15)

Rutas bajo el shell (requieren sesión de SuperAdmin):

| Ruta | Pantalla |
| --- | --- |
| `/accounts` | Lista de cuentas con rol, Tenant y estado; búsqueda por email/UUID y filtros por rol y estado |
| Modal **Provision Parking Admin** | Formulario para provisionar un Parking Admin ligado a un Tenant activo |
| `/accounts/{accountId}` | Detalle: cuenta, asignación de rol, actividad reciente; acciones **Assign role** y **Change status** |
| `/audit` | Auditoría paginada por el servidor, con filtros por cuenta y acción en la URL (`/audit?accountId=…`) |

Endpoints del contrato usados:

| Endpoint | Uso en la app |
| --- | --- |
| `GET /api/v1/accounts` | Lista de cuentas |
| `GET /api/v1/accounts/{accountId}` | Detalle de la cuenta |
| `GET /api/v1/accounts/{accountId}/role` | Rol de cada fila de la lista y del detalle (una petición por cuenta, en paralelo) |
| `PUT /api/v1/accounts/{accountId}/role` | Asignar rol y, para `PARKING_ADMIN`, su Tenant |
| `PATCH /api/v1/accounts/{accountId}/status` | Cambiar el estado (`ACTIVE`, `SUSPENDED`, `LOCKED`, `INACTIVE`) |
| `POST /api/v1/accounts/parking-admin` | Provisionar un Parking Admin (US15) |
| `GET /api/v1/audit-entries` | Auditoría por fecha descendente, con 25 filas por página y filtros por cuenta y acción |
| `GET /api/v1/audit-entries/actions` | Opciones para el filtro de acciones |

Reglas aplicadas en la UI y emuladas por el mock:

- Solo `SUPER_ADMIN` puede usar estas rutas (`401` sin token, `403` con otro rol).
- Un SuperAdmin **no puede cambiar su propia cuenta** (estado ni rol): la UI deshabilita las
  acciones y el mock responde `409 SELF_MODIFICATION`.
- Un estado distinto de `ACTIVE` **revoca las sesiones activas** (`22-bounded-2.md`): en el mock el
  token de esa cuenta deja de ser válido de inmediato y no puede renovarse.
- `PENDING` no se ofrece como destino de un cambio de estado.
- `PARKING_ADMIN` exige exactamente un Tenant **activo**; los roles de plataforma no llevan Tenant.

Escenarios US15 cubiertos:

1. **Habilitación correcta** → crea la cuenta con el único rol `PARKING_ADMIN`, su
   perfil y su Tenant, y muestra el aviso de invitación enviada. En el mock se muestra además el
   código de configuración para la demo.
2. **Datos inválidos o duplicados** → validación por campo; solo se listan Tenants activos; el
   backend rechaza Tenant inactivo y correo repetido con `409`; la UI muestra la causa.
3. **Restricción del registro público** → no aplica a esta consola: el registro público solo crea
   `DRIVER`; esta app es el único lugar donde se crean cuentas Parking Admin.

El backend pagina `GET /accounts` y `GET /audit-entries` con `page` desde cero.
La lista de cuentas recorre las páginas y consulta el rol de cada cuenta. El alta de un
Parking Admin devuelve `account`, `roleAssignment` y `profile`.

## Facturación B2B (Parte 5 · US22)

Módulo de **solo consulta**: la consola no crea ni modifica nada de facturación. Rutas bajo el
shell (requieren sesión de SuperAdmin), organizadas como pestañas con URL propia:

| Ruta | Pantalla |
| --- | --- |
| `/billing` | Redirige a `/billing/subscriptions` |
| `/billing/subscriptions` | Suscripciones por Tenant con el *snapshot* del plan (periodo, spots facturados, precio mensual y total del periodo); búsqueda por Tenant/plan/UUID, filtro por estado y resumen (activas, recurrente mensual, vencidas) |
| `/billing/plans` | Catálogo de planes y **cotizador** (S/ 30 de uso del app + S/ 1 por Parking Spot, por mes). Permite precargar los spots desde un Tenant |
| `/billing/documents` | Boletas y facturas electrónicas (`ISSUED`/`VOID`): búsqueda, filtros por tipo y estado y diálogo con el detalle y los `taxData` |
| `/billing/balances` | Resumen de cargos pendientes de conductores por Tenant, con importe y antigüedad |

Endpoints del contrato usados (todos `GET`, solo `SUPER_ADMIN`):

| Endpoint | Uso en la app |
| --- | --- |
| `GET /api/v1/subscriptions` | Tabla de suscripciones |
| `GET /api/v1/subscriptions/plans` | Catálogo de planes |
| `GET /api/v1/subscriptions/plans/{code}/estimate?parkingSpotCount=` | Cotizador (el cálculo siempre lo hace el backend) |
| `GET /api/v1/billing-documents/all` | Tabla de documentos |
| `GET /api/v1/outstanding-balances` | Saldos pendientes |
| `GET /api/v1/parking-zones?tenantId=` | Zonas del Tenant elegido en el cotizador (solo descriptivo) |
| `GET /api/v1/parking-spots?zoneId=` | Spots registrados por zona, que se suman para precargar el cotizador |

Reglas aplicadas en la UI y emuladas por el mock:

- Solo `SUPER_ADMIN` puede usar estas rutas (`401` sin token, `403` con otro rol).
- Precio mensual = `app_usage_price + price_per_iot_device × parking_spot_count`; el total del
  periodo lo multiplica por `billing_period_months`. Una suscripción usa **su snapshot**, no el
  catálogo vigente.
- Un documento solo trae `paymentId`: el Tenant se resuelve por la suscripción pagada con él. Si esa
  consulta falla, la columna muestra «—» y la tabla sigue funcionando.
- Las fechas visibles se formatean en la zona horaria local del navegador. El API conserva los instantes en UTC.
- El cotizador valida el número de spots (entero entre 0 y 10000); cualquier edición invalida la
  cotización mostrada.

El catálogo de empresas usa el código `TENANT_MONTHLY`. Los saldos abiertos se vinculan
al cargo de un conductor y al Tenant de la reserva. Los saldos regularizados quedan fuera
del total. La lista de documentos incluye los comprobantes que el backend tiene registrados.

## Calidad: tests, lint y accesibilidad (Parte 6)

La sexta parte cierra la calidad del proyecto. Herramientas:

| Comando | Herramienta | Qué verifica |
| --- | --- | --- |
| `npm test` / `npm run test:ci` | Karma + Jasmine (Chrome Headless en CI) | 53 specs en 6 archivos: sesión y guard de SuperAdmin, interceptor mock (`mock-http`), bitácora de auditoría, formato de cuentas y formato de facturación |
| `npm run lint` | ESLint 9 (flat config) + `angular-eslint` 20 | Reglas de TypeScript, selectores `app-*`, plantillas Angular y estilo de código en `**/*.ts` y `**/*.html` |

Archivos clave:

- **`eslint.config.js`** — configuración plana de ESLint: `eslint.configs.recommended` +
  `typescript-eslint` recomendado + `angular.configs.tsRecommended` para TS y
  `angular.configs.templateRecommended` para plantillas HTML (con procesamiento de plantillas
  inline vía `angular.processInlineTemplates`). Ignora `dist/`, `coverage/`, `node_modules/`
  y `.angular/`.
- **`*.spec.ts`** — los tests cubren la lógica con datos sembrados (los componentes se
  validan con el testeo manual); ninguna pantalla depende de un test frágil de DOM.

Convenciones de accesibilidad aplicadas en toda la UI:

- Estados de carga con `role="status"`, errores con `role="alert"` y botón **Retry**.
- Iconos decorativos con `aria-hidden="true"`; etiquetas visibles en todos los campos.
- Navegación por teclado completa con foco visible (tokens `:focus-visible` de Material).
- Contraste del tema oscuro SpotGo verificado sobre `--mat-sys-*` sobrescritos.

## Estructura del proyecto

```
spotgo-admin-web-app/
├── public/
│   └── assets/spotgo-logo.png        # imágenes servidas tal cual
├── src/
│   ├── index.html                    # fuentes, favicon, <app-root>
│   ├── main.ts                       # bootstrap de la aplicación
│   ├── styles.scss                   # tema Material 3 SpotGo + estilos globales
│   ├── environments/
│   │   └── environment.ts            # flag de mocks y apiBaseUrl
│   └── app/
│       ├── app.config.ts             # providers (router, http + interceptor, animaciones)
│       ├── app.routes.ts             # rutas (layout + lazy loading por módulo)
│       ├── app.component.*           # raíz: solo <router-outlet>
│       ├── core/
│       │   ├── api/
│       │   │   ├── mock-api.interceptor.ts   # capa mock ⇄ backend real (MOCK_ROUTES)
│       │   │   └── mock-http.ts          # ok/failure/guard SUPER_ADMIN/fixtureId para mocks (desde Parte 5)
│       │   ├── auth/
│       │   │   ├── auth.models.ts        # tipos del contrato IAM (enums exactos)
│       │   │   ├── auth.service.ts       # sesión (signals) + persistencia
│       │   │   ├── auth.interceptor.ts   # Authorization Bearer + refresh en 401
│       │   │   ├── auth.guard.ts         # authGuard (SuperAdmin) y guestGuard
│       │   │   └── auth.mock.ts          # cuentas sembradas + rutas IAM mock
│       │   ├── accounts/
│       │   │   ├── account.models.ts     # cuentas, roles, auditoría, Page<T>
│       │   │   ├── accounts.service.ts   # /accounts y /audit-entries
│       │   │   ├── accounts.mock.ts      # rutas mock (solo SUPER_ADMIN, reglas US15)
│       │   │   └── audit.store.ts        # bitácora en memoria (sembrada + eventos en vivo)
│       │   ├── billing/
│       │   │   ├── billing.models.ts     # suscripciones, planes, documentos, saldos, cotización
│       │   │   ├── billing.service.ts    # GET de facturación (solo consulta)
│       │   │   └── billing.mock.ts       # datos sembrados + rutas mock (solo SUPER_ADMIN)
│       │   ├── tenants/
│       │   │   ├── tenant.models.ts      # TenantView, rules JSONB, onboard (US14)
│       │   │   ├── tenants.service.ts    # GET/POST/PUT /tenants + changeStatus()
│       │   │   └── tenants.mock.ts       # tenants sembrados + rutas mock
│       │   └── layout/shell.component.*  # sidenav + toolbar + menú de usuario
│       ├── shared/
│       │   ├── confirm-dialog/       # diálogo de confirmación reutilizable
│       │   └── status-chip/          # chip de estado/resultado/rol
│       └── features/
│           ├── auth/sign-in.*       # pantalla de acceso del SuperAdmin
│           ├── tenants/
│           │   ├── tenant-list.*         # lista, búsqueda y filtro por estado
│           │   ├── tenant-detail.*       # empresa, facility, contacto, rules, suspender/activar
│           │   ├── tenant-edit.*         # edición de datos y rules (PUT)
│           │   └── tenant-onboard.*      # wizard de alta de cliente (US14)
│           ├── accounts/
│           │   ├── account-list.*        # lista, búsqueda y filtros por rol/estado
│           │   ├── account-detail.*      # cuenta, rol, actividad; cambiar estado/rol
│           │   ├── account-provision.*   # provisionar Parking Admin (US15)
│           │   ├── account-status-dialog.component.ts
│           │   ├── account-role-dialog.component.ts
│           │   └── account-format.ts     # tonos de chip, etiquetas y mensajes de error
│           ├── audit/audit-list.*        # auditoría paginada con filtro por cuenta
│           ├── billing/
│           │   ├── billing-shell.*           # cabecera + pestañas (rutas hijas)
│           │   ├── subscription-list.*       # suscripciones con snapshot del plan
│           │   ├── plans-quote.*             # catálogo de planes + cotizador
│           │   ├── document-list.*           # boletas/facturas + diálogo de detalle
│           │   ├── billing-document-dialog.component.ts
│           │   ├── balance-list.*            # saldos pendientes
│           │   ├── billing-format.ts         # dinero (S/), tonos, etiquetas, errores
│           │   └── billing-common.scss       # estilos compartidos de las pantallas
│           └── overview/            # bienvenida + snapshot de negocio (KPIs)
├── angular.json
├── eslint.config.js              # ESLint 9 flat config (angular-eslint 20)
├── tsconfig.json / tsconfig.app.json / tsconfig.spec.json
└── package.json
```

### Tema visual

Los tokens de marca viven en `src/styles.scss`, dentro del bloque `:root`:

| Token CSS | Valor | Uso |
| --- | --- | --- |
| `--spotgo-base` | `#0F0D17` | Fondo principal |
| `--spotgo-block` | `#263044` | Bloques / superficies elevadas |
| `--spotgo-action` | `#FFD84D` | Color de acción (primario) |
| `--spotgo-available` | `#44E38B` | Estado disponible / correcto |
| `--spotgo-error` | `#FF5D68` | Estado de error |
| `--spotgo-text` | `#F7F5FA` | Texto principal |

Se generan con `@include mat.theme(...)` (`theme-type: dark`, tipografía **Plus Jakarta Sans**,
spacing múltiplo de 4) y se ajustan sobrescribiendo las variables `--mat-sys-*`, de modo que
todos los componentes de Material heredan la paleta SpotGo automáticamente.

---

## Roadmap

| Parte | Módulo | Estado |
| --- | --- | --- |
| 1 | Andamiaje, identidad visual, layout y rutas | ✅ Entregada |
| 2 | Autenticación del SuperAdmin (sign-in / refresh / sign-out) | ✅ Entregada |
| 3 | Gestión de Tenants y *onboarding* (US14) | ✅ Entregada |
| 4 | Cuentas, roles y auditoría (US15) | ✅ Entregada |
| 5 | Facturación B2B en modo consulta (US22) | ✅ Entregada |
| 6 | Calidad: estados de UI, accesibilidad, tests y lint | ✅ Entregada |

---

## Despliegue en Render

Usa el `render.yaml` de este repositorio para crear el Static Site. Si ya existe un sitio, aplica
estos valores en su configuración.

| Parámetro | Valor |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build:render` |
| Publish Directory | `dist/spotgo-admin-web-app/browser` |
| Node | `22` |
| Rewrite SPA | `/*` → `/index.html` |
| `SPOTGO_API_BASE_URL` | URL HTTPS pública del backend terminada en `/api/v1` |

Configura `CORS_ALLOWED_ORIGIN` en el **backend** con el origen HTTPS exacto del Static Site,
sin ruta ni barra final. Despliega primero el backend actualizado para habilitar las rutas que usa
el panel. El backend debe tener Resend configurado con `RESEND_API_KEY` y
`APP_PASSWORD_RESET_FROM_EMAIL` para las invitaciones.

El build valida e incorpora la URL pública al HTML generado. Configura las credenciales de
PostgreSQL, JWT y Resend únicamente en el backend. Para comprobar el sitio publicado, abre
`/accounts` directamente, inicia sesión y verifica que el navegador consulte el backend
configurado. Desde **Accounts → Invite SuperAdmin**, se envía un código de un solo uso.
La persona invitada lo canjea en **Use a setup or password reset code** y elige su contraseña.

---

## Convenciones

- Componentes **standalone** con `ChangeDetectionStrategy.OnPush` y estado en **signals**.
- Rutas de módulo con `loadComponent` / `loadChildren` (lazy).
- UI en **inglés** (coherente con el contrato REST y con la app Flutter de administración).
- IDs `UUID`, fechas en **ISO 8601**, enums en mayúsculas (`SUPER_ADMIN`, `ACTIVE`, …) y montos
  numéricos: siempre el formato exacto del backend.
- Espaciado en múltiplos de 4 (24 px en desktop); foco de teclado visible en todo momento.

---

## Licencia

Distribuido bajo la licencia incluida en [`LICENSE`](./LICENSE).
