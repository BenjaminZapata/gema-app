// GemaApp sin Docker: la app corre con Node.js y usa el MySQL instalado en Windows.
//   node scripts/local.mjs actualizar        respaldo, dependencias, compilación, base y arranque (lo usa gema.bat)
//   node scripts/local.mjs iniciar           arranca la app en segundo plano (lo usa el inicio de Windows)
//   node scripts/local.mjs abrir             arranca la app y abre Google Chrome (lo usa abrir-gema.bat)
//   node scripts/local.mjs cerrar            detiene la app y respalda la base (lo usa cerrar-gema.bat)
//   node scripts/local.mjs detener
//   node scripts/local.mjs respaldar
//   node scripts/local.mjs inicio-automatico la arranca sola al iniciar sesión en Windows
import { execSync, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = path.resolve(path.dirname(ESTE), "..");
const ARCHIVO_ENV = path.join(RAIZ, ".env.production");
const LOGS = path.join(RAIZ, "logs");
const CONTROL = path.join(LOGS, "control.json"); // puerto y clave para detener la app
const PUERTO = Number(process.env.GEMA_PUERTO ?? 3000);
const WINDOWS = process.platform === "win32";

class Aviso extends Error {}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const paso = (n, texto) => console.log(`\n[${n}/6] ${texto}`);

function leerConfiguracion() {
  if (!fs.existsSync(ARCHIVO_ENV)) {
    throw new Aviso("No existe .env.production. Copiá .env.production.example con ese nombre y completá DATABASE_URL.");
  }
  let texto = fs.readFileSync(ARCHIVO_ENV, "utf8").replace(/^\uFEFF/, "");
  let valores = parseEnv(texto);
  if (!valores.DATABASE_URL) {
    throw new Aviso(
      "No se pudo leer DATABASE_URL en .env.production.\nTiene que estar en un renglón propio, sin espacios alrededor del = y con las comillas cerradas:\n" +
        'DATABASE_URL="mysql://USUARIO:CLAVE@localhost:3306/gema"'
    );
  }
  let url;
  try {
    url = new URL(valores.DATABASE_URL);
  } catch {
    throw new Aviso("DATABASE_URL no es una dirección válida. Si la clave tiene símbolos (@ : / #), hay que escribirlos codificados (por ejemplo, @ es %40).");
  }
  if (url.protocol !== "mysql:" || url.pathname.length < 2) throw new Aviso("DATABASE_URL tiene que ser mysql://USUARIO:CLAVE@localhost:3306/BASE");
  // El mismo archivo sirve con y sin Docker: ese nombre solo tiene sentido desde un contenedor.
  if (["host.docker.internal", "localhost"].includes(url.hostname)) url.hostname = "127.0.0.1";
  if (!valores.SESION_SECRETO) {
    fs.appendFileSync(ARCHIVO_ENV, `${texto === "" || texto.endsWith("\n") ? "" : "\r\n"}SESION_SECRETO=${randomBytes(48).toString("base64url")}\r\n`);
    texto = fs.readFileSync(ARCHIVO_ENV, "utf8").replace(/^\uFEFF/, "");
    valores = parseEnv(texto);
    console.log("Se generó SESION_SECRETO en .env.production");
  }
  return { url, valores: { ...valores, DATABASE_URL: url.href } };
}

const entorno = (valores) => ({ ...process.env, ...valores, TZ: "America/Argentina/Buenos_Aires", GEMA_SIN_DOCKER: "1" });

function buscarMysqldump() {
  if (spawnSync("mysqldump", ["--version"]).status === 0) return "mysqldump";
  for (const base of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]].filter(Boolean)) {
    const carpeta = path.join(base, "MySQL");
    if (!fs.existsSync(carpeta)) continue;
    // La versión más nueva primero.
    const versiones = fs.readdirSync(carpeta).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versiones) {
      const exe = path.join(carpeta, v, "bin", "mysqldump.exe");
      if (fs.existsSync(exe)) return exe;
    }
  }
  throw new Aviso("No se encontró mysqldump (viene con MySQL Server). Sin respaldo no se actualiza nada.");
}

function respaldar({ url }) {
  const carpeta = path.join(RAIZ, "respaldos");
  fs.mkdirSync(carpeta, { recursive: true });
  const f = new Date();
  const dos = (n) => String(n).padStart(2, "0");
  const nombre = `gema-${f.getFullYear()}${dos(f.getMonth() + 1)}${dos(f.getDate())}-${dos(f.getHours())}${dos(f.getMinutes())}${dos(f.getSeconds())}.sql`;
  const archivo = path.join(carpeta, nombre);
  const r = spawnSync(
    buscarMysqldump(),
    [
      "-h", url.hostname, "-P", url.port || "3306", "-u", decodeURIComponent(url.username),
      "--default-character-set=utf8mb4", "--single-transaction", "--routines", "--no-tablespaces", "--add-drop-database",
      `--result-file=${archivo}`, "--databases", decodeURIComponent(url.pathname.slice(1)),
    ],
    // La clave va por el entorno para que no quede a la vista en la lista de procesos.
    { env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) }, encoding: "utf8" }
  );
  const completo = r.status === 0 && fs.existsSync(archivo) && leerFinal(archivo).includes("Dump completed");
  if (!completo) {
    fs.rmSync(archivo, { force: true });
    throw new Aviso(`No se pudo respaldar la base: ${(r.stderr || r.error?.message || "respaldo incompleto").trim()}`);
  }
  console.log(`Respaldo creado: ${archivo}`);
}

function leerFinal(archivo) {
  const { size } = fs.statSync(archivo);
  const largo = Math.min(size, 200);
  const buffer = Buffer.alloc(largo);
  const fd = fs.openSync(archivo, "r");
  fs.readSync(fd, buffer, 0, largo, size - largo);
  fs.closeSync(fd);
  return buffer.toString("utf8");
}

const responde = (ruta = "/login") =>
  new Promise((ok) => {
    const p = http.get({ host: "127.0.0.1", port: PUERTO, path: ruta, timeout: 5000 }, (r) => {
      r.resume();
      ok(r.statusCode ?? 0);
    });
    p.on("timeout", () => p.destroy());
    p.on("error", () => ok(0));
  });

async function detener() {
  if (!fs.existsSync(CONTROL)) return false;
  const { puerto, clave } = JSON.parse(fs.readFileSync(CONTROL, "utf8"));
  const pedido = await new Promise((ok) => {
    const p = http.request({ host: "127.0.0.1", port: puerto, path: "/detener", method: "POST", headers: { "x-clave": clave }, timeout: 20000 }, (r) => {
      r.resume();
      ok(r.statusCode === 200);
    });
    p.on("timeout", () => p.destroy());
    p.on("error", () => ok(false));
    p.end();
  });
  fs.rmSync(CONTROL, { force: true });
  if (pedido) await esperar(1000);
  return pedido;
}

// Queda en segundo plano: mantiene la app andando y la vuelve a levantar si se cae.
async function supervisar() {
  const { valores } = leerConfiguracion();
  fs.mkdirSync(LOGS, { recursive: true });
  const registro = path.join(LOGS, "app.log");
  if (fs.existsSync(registro) && fs.statSync(registro).size > 5_000_000) fs.renameSync(registro, path.join(LOGS, "app.anterior.log"));
  const salida = fs.openSync(registro, "a");
  let deteniendo = false;
  let app;
  const levantar = () => {
    fs.writeSync(salida, `\n--- ${new Date().toLocaleString("es-AR")} inicio\n`);
    app = spawn(process.execPath, [path.join(RAIZ, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(PUERTO)], {
      cwd: RAIZ,
      env: { ...entorno(valores), NODE_ENV: "production" },
      stdio: ["ignore", salida, salida],
      windowsHide: true,
    });
    app.on("exit", () => {
      if (!deteniendo) setTimeout(levantar, 5000);
    });
  };
  const clave = randomBytes(24).toString("hex");
  const control = http.createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/detener" || req.headers["x-clave"] !== clave) return res.writeHead(403).end();
    deteniendo = true;
    const listo = () => res.writeHead(200).end("ok", () => process.exit(0));
    if (app.exitCode !== null) return listo();
    app.once("exit", listo);
    app.kill();
  });
  control.listen(0, "127.0.0.1", () => {
    fs.writeFileSync(CONTROL, JSON.stringify({ puerto: control.address().port, clave }));
    levantar();
  });
}

async function iniciar() {
  if (await responde()) {
    console.log(`Ya hay algo funcionando en http://localhost:${PUERTO}`);
    return;
  }
  leerConfiguracion();
  if (!fs.existsSync(path.join(RAIZ, ".next", "BUILD_ID"))) throw new Aviso("La app todavía no está instalada: ejecutá gema.bat");
  await detener();
  spawn(process.execPath, [ESTE, "supervisar"], { cwd: RAIZ, detached: true, stdio: "ignore", windowsHide: true }).unref();
  for (let i = 0; i < 60; i++) {
    await esperar(1000);
    if ((await responde()) === 200) {
      console.log(`GemaApp funcionando en http://localhost:${PUERTO}`);
      return;
    }
  }
  throw new Aviso("La app no respondió. El detalle está en logs\\app.log");
}

async function actualizar() {
  paso(1, "Revisando configuración...");
  const config = leerConfiguracion();
  const correr = (comando) => execSync(comando, { cwd: RAIZ, stdio: "inherit", env: entorno(config.valores) });

  paso(2, "Respaldando la base de datos...");
  respaldar(config);

  paso(3, "Deteniendo la versión anterior...");
  await detener();
  if (await responde()) {
    throw new Aviso(
      `El puerto ${PUERTO} está ocupado. Si es la versión con Docker, detenela con:\n  docker compose -f docker-compose.prod.yml --env-file .env.production down`
    );
  }

  paso(4, "Instalando y compilando (puede tardar unos minutos)...");
  try {
    correr("npm ci --include=dev --no-audit --no-fund");
    correr("npx prisma generate");
    correr("npm run build");
  } catch {
    throw new Aviso("Falló la instalación. La base no se modificó. La app quedó detenida: revisá la conexión a internet y volvé a ejecutar gema.bat.");
  }

  paso(5, "Aplicando cambios a la base de datos...");
  try {
    correr("node scripts/migrar.mjs");
  } catch {
    throw new Aviso("Falló la actualización de la base. La app quedó detenida y el respaldo de hoy está en la carpeta respaldos.");
  }

  paso(6, "Iniciando la aplicación...");
  await iniciar();
}

// Chrome si está instalado; si no, el navegador predeterminado.
function abrirNavegador() {
  const direccion = `http://localhost:${PUERTO}`;
  const chrome = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((base) => path.join(base, "Google", "Chrome", "Application", "chrome.exe"))
    .find((exe) => fs.existsSync(exe));
  const [programa, argumentos] = chrome ? [chrome, [direccion]] : ["explorer.exe", [direccion]];
  const p = spawn(programa, argumentos, { detached: true, stdio: "ignore" });
  p.on("error", () => console.log(`Abrí ${direccion} en el navegador`));
  p.unref();
}

async function cerrar() {
  console.log((await detener()) ? "GemaApp detenida" : "GemaApp no estaba funcionando");
  console.log("Respaldando la base de datos...");
  respaldar(leerConfiguracion());
}

function inicioAutomatico() {
  if (!WINDOWS) throw new Aviso("El inicio automático es solo para Windows");
  const destino = path.join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "GemaApp.cmd");
  // chcp 65001: por si la carpeta tiene tildes o ñ.
  fs.writeFileSync(destino, `@echo off\r\nchcp 65001 >nul\r\n"${process.execPath}" "${ESTE}" iniciar\r\n`);
  console.log(`Listo: GemaApp arranca sola al iniciar sesión en Windows.\nPara quitarlo, borrá ${destino}`);
}

const comandos = {
  actualizar,
  iniciar,
  supervisar,
  abrir: async () => {
    await iniciar();
    abrirNavegador();
  },
  cerrar,
  detener: async () => console.log((await detener()) ? "GemaApp detenida" : "GemaApp no estaba funcionando"),
  respaldar: () => respaldar(leerConfiguracion()),
  "inicio-automatico": inicioAutomatico,
};

try {
  const comando = comandos[process.argv[2]];
  if (!comando) throw new Aviso(`Usá uno de: ${Object.keys(comandos).filter((c) => c !== "supervisar").join(", ")}`);
  await comando();
} catch (error) {
  console.error(`\nERROR: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
