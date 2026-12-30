# Sistema de Gestión Integral para Librería Gema

## Introducción General

Este proyecto implementa una solución tecnológica integral diseñada específicamente para la **Librería Gema**. El sistema consiste en una aplicación web dinámica que unifica la gestión de inventario, ventas, gastos y análisis del negocio en una interfaz moderna y fácil de usar.

La aplicación ha sido desarrollada pensando en una ejecución completamente local, donde una única computadora actúa como cliente y servidor simultáneamente. Esto elimina la necesidad de despliegues en la nube o configuraciones de dominio complejas, enfocándose en proveer una herramienta potente y accesible para la operación diaria de la librería.

## Objetivos del Sistema y Funcionalidades Clave

El propósito fundamental de esta aplicación es optimizar y simplificar la administración de la Librería Gema. Para ello, el sistema ofrece las siguientes funcionalidades:

- **Gestión de Productos:**
  - Registro y administración detallada de productos.
  - Campos incluyen: código de identificación, descripción (opcional), nombre, categoría, stock disponible, stock mínimo (para alertas de pedidos basados en faltantes), precio de compra, precio de venta al público, proveedor asociado, fecha de vencimiento (opcional) y un indicador de disponibilidad para la tienda online.
- **Registro de Ventas:**
  - Interfaz para la captura y almacenamiento eficiente de las transacciones de venta.
  - Permite la inclusión de múltiples productos previamente registrados en cada venta.
- **Registro de Gastos:**
  - Módulo para registrar todos los egresos del negocio.
  - Cubre diversos tipos de gastos como pagos de servicios, impuestos, pedidos a distribuidores, sueldos y otros gastos operativos.
- **Análisis de Ventas y Gastos:**
  - Herramientas visuales para la evaluación del rendimiento del negocio.
  - Consulta de productos más vendidos (filtrables por categoría o nombre).
  - Cálculo y visualización de totales de ingresos y egresos para un análisis financiero claro.

## Tecnologías Utilizadas

La solución se ha construido utilizando un stack tecnológico moderno y eficiente:

- **Framework Principal:** [Next.js](https://nextjs.org/) (con React y TypeScript) - Utilizado para desarrollar tanto el frontend como el backend (API interna) en un entorno unificado.
- **Manejo de Estado Global:** [Redux](https://redux.js.org/) - Para una gestión de estados centralizada y predecible a lo largo de la aplicación.
- **Interfaz de Usuario (UI):** [Material UI (MUI)](https://mui.com/) - Para un diseño de interfaz de usuario profesional, consistente y con componentes reutilizables.
- **ORM (Object-Relational Mapper):** [Prisma](https://www.prisma.io/) - Para una interacción segura, tipada y eficiente con la base de datos.
- **Peticiones HTTP:** [Axios](https://axios-http.com/) - Para la comunicación entre el frontend y la API interna de Next.js.
- **Base de Datos:** [MySQL](https://www.mysql.com/) - Sistema de gestión de base de datos relacional para almacenar toda la información crítica del negocio (productos, ventas, gastos, proveedores).
- **Entorno de Ejecución:** Local (la misma máquina actúa como cliente y servidor).

## Configuración y Ejecución Local

Para ejecutar este proyecto en tu entorno local, sigue estos pasos generales:

1.  **Prerrequisitos:**

    - Node.js (se recomienda la última versión LTS)
    - npm o yarn
    - Un servidor de base de datos MySQL instalado y en ejecución.

2.  **Clonar el Repositorio:**

    ```bash
    git clone https://github.com/BenjaminZapata/gema-app.git
    cd gema-app
    ```

3.  **Instalar Dependencias:**

    ```bash
    npm install
    # o
    yarn install
    ```

4.  **Configuración de la Base de Datos:**

    - Crea una base de datos MySQL para el proyecto.
    - Configura el archivo `.env` en la raíz del proyecto con tu cadena de conexión a la base de datos. Prisma usa la variable `DATABASE_URL`. Ejemplo:
      ```env
      DATABASE_URL="mysql://USUARIO:CONTRASEÑA@HOST:PUERTO/NOMBRE_BASE_DE_DATOS"
      ```
    - Ejecuta las migraciones de Prisma para crear las tablas en tu base de datos:
      ```bash
      npx prisma migrate dev
      ```

5.  **Ejecutar la Aplicación en Modo Desarrollo:**
    ```bash
    npm run dev
    # o
    yarn dev
    ```
    La aplicación debería estar disponible en `http://localhost:3000` (o el puerto que Next.js indique).

## Despliegue en Producción con Docker

1. Crea el archivo de configuración de producción a partir del ejemplo:
    ```bash
    copy .env.production.example .env.production
    ```

2. Completa `DATABASE_URL` en `.env.production` con la cadena de conexión de tu base de datos MySQL.

   - Si MySQL está instalado en la máquina host (fuera de Docker) en Windows, usa `host.docker.internal` en la URL:
     ```env
     DATABASE_URL="mysql://root:root@host.docker.internal:3306/gema"
     ```
   - Si usas una base de datos externa fuera del host Docker, reemplaza `host.docker.internal` por la dirección real del servidor MySQL.

3. Arranca el despliegue con Docker Compose:
    ```bash
    start.bat
    ```

> Nota: este repositorio ignora archivos `.env*`, por lo que las credenciales de producción no se deben subir a Git.

## Uso en Windows sin Docker

La app corre con Node.js y usa el MySQL instalado en la PC. Los datos no se migran: es la misma base que usa la versión con Docker.

1. Instalá [Node.js](https://nodejs.org) (versión LTS).
2. Si estaba la versión con Docker, detenela: `docker compose -f docker-compose.prod.yml --env-file .env.production down`
3. Ejecutá `gema.bat`: baja la última versión, respalda la base, compila, aplica los cambios a la base e inicia la app en `http://localhost:3000`. Sirve también para actualizar.
4. Para que arranque sola al iniciar sesión en Windows: `node scripts/local.mjs inicio-automatico`

Si preferís que no quede siempre encendida, salteá el paso 4: `abrir-gema.bat` la inicia y abre Google Chrome, y `cerrar-gema.bat` la apaga y respalda la base.

Otros comandos: `node scripts/local.mjs iniciar`, `detener` y `respaldar`. Los registros quedan en `logs`.

## Respaldos y restauración

Cada vez que se ejecuta `start.bat`, antes de aplicar cualquier cambio a la base se genera un respaldo completo en `respaldos\gema-AAAAMMDD-HHMMSS.sql`. Si el respaldo falla, el despliegue se detiene sin tocar la base.

Para restaurar un respaldo (borra la base actual y la deja exactamente como estaba al momento del respaldo, incluido el registro de migraciones):

    mysql -u root -p < respaldos\gema-AAAAMMDD-HHMMSS.sql

No hace falta indicar el nombre de la base: el archivo ya lo incluye.

## Usuarios y primer ingreso

Después de la primera actualización con usuarios, al abrir `http://localhost:3000` aparece la pantalla **Configuración inicial** para crear el usuario del dueño (contraseña de al menos 8 caracteres). Desde **Usuarios** en el menú lateral, el dueño crea gerentes y empleados (PIN de 4 a 6 números).

- Cada persona entra tocando su tarjeta e ingresando su PIN o contraseña. La sesión dura 12 horas.
- **Cambiar usuario**, abajo en el menú lateral, vuelve al panel de usuarios.
- 5 intentos fallidos bloquean al usuario 5 minutos. El dueño o un gerente pueden desbloquearlo cargándole una clave nueva.
