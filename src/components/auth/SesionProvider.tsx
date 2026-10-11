"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/hooks/reduxHooks";
import { cargarSesion } from "@/redux/slices/sesionSlice";
import { instalarInterceptores, RUTAS_PUBLICAS } from "@/lib/auth/cliente";

if (typeof window !== "undefined") instalarInterceptores();

export const SesionProvider = ({ children }: { children: React.ReactNode }) => {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const estado = useAppSelector((state) => state.sesion.estado);

  useEffect(() => {
    if (pathname && !RUTAS_PUBLICAS.includes(pathname) && estado === "idle") {
      dispatch(cargarSesion());
    }
  }, [dispatch, pathname, estado]);

  return <>{children}</>;
};
