"use client";

import React from "react";
import { Box } from "@mui/material";
import { usePathname } from "next/navigation";
import { Navbar } from "../navbar/Navbar";
import { RUTAS_PUBLICAS } from "@/lib/auth/cliente";

export const PageLayout = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  // Login, setup y el ticket imprimible se muestran sin menú lateral.
  if (pathname && (RUTAS_PUBLICAS.includes(pathname) || /^\/ventas\/\d+\/ticket$/.test(pathname))) return <>{children}</>;

  return (
    <Box display={"flex"}>
      <Navbar />
      <Box
        ml={9}
        padding={2}
        minHeight={"100vh"}
        width={"calc(100vw - 72px)"}
        sx={{ background: "whitesmoke" }}
      >
        {children}
      </Box>
    </Box>
  );
};
