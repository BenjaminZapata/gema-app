import { NextResponse, type NextRequest } from "next/server";
import { puede } from "@/lib/auth/permisos";
import { COOKIE_SESION, verificarSesion } from "@/lib/auth/sesion";

export async function middleware(req: NextRequest) {
  const sesion = await verificarSesion(req.cookies.get(COOKIE_SESION)?.value, process.env.SESION_SECRETO ?? "");
  if (!sesion) return NextResponse.redirect(new URL("/login", req.url));

  const { pathname } = req.nextUrl;
  if (pathname === "/" && !puede(sesion.rol, "panel.ver")) {
    return NextResponse.redirect(new URL("/ventas", req.url));
  }
  if (pathname.startsWith("/usuarios") && !puede(sesion.rol, "usuarios.gestionarEmpleados")) {
    return NextResponse.redirect(new URL("/ventas", req.url));
  }
  if (pathname.startsWith("/actividad") && !puede(sesion.rol, "actividad.ver")) {
    return NextResponse.redirect(new URL("/ventas", req.url));
  }
  if (pathname.startsWith("/configuracion") && !puede(sesion.rol, "configuracion.editar")) {
    return NextResponse.redirect(new URL("/ventas", req.url));
  }
  return NextResponse.next();
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|public|login|setup).*)"],
};
