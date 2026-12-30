"use client";

import React, { useRef, useState } from "react";
import { Avatar, Box, Typography } from "@mui/material";
import { LinkButton, StyledNavbar } from "./StyledComponents";
import { usePathname, useRouter } from "next/navigation";
import AttachMoneyIcon from "@mui/icons-material/AttachMoney";
import ContactPhoneIcon from "@mui/icons-material/ContactPhone";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import GroupIcon from "@mui/icons-material/Group";
import HomeIcon from "@mui/icons-material/Home";
import HistoryIcon from "@mui/icons-material/History";
import KeyIcon from "@mui/icons-material/Key";
import MoveToInboxIcon from "@mui/icons-material/MoveToInbox";
import PointOfSaleIcon from "@mui/icons-material/PointOfSale";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import SettingsIcon from "@mui/icons-material/Settings";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import SwitchAccountIcon from "@mui/icons-material/SwitchAccount";
import { ETIQUETA_ROL, puede, type Accion } from "@/lib/auth/permisos";
import { cerrarSesion, useSesion } from "@/hooks/useSesion";
import { DialogoCambiarClave } from "@/components/auth/DialogoCambiarClave";

const menuOptions: Array<{ name: string; link: string; icon: React.ReactNode; permiso?: Accion }> = [
  { name: "Inicio", link: "/", icon: <HomeIcon sx={{ width: "32px" }} />, permiso: "panel.ver" },
  { name: "Productos", link: "/productos", icon: <FormatListBulletedIcon sx={{ width: "32px" }} /> },
  { name: "Ingreso de stock", link: "/ingreso", icon: <MoveToInboxIcon sx={{ width: "32px" }} />, permiso: "stock.ingresar" },
  { name: "Ventas", link: "/ventas", icon: <ShoppingCartIcon sx={{ width: "32px" }} /> },
  { name: "Clientes", link: "/clientes", icon: <ContactPhoneIcon sx={{ width: "32px" }} />, permiso: "clientes.ver" },
  { name: "Facturación", link: "/facturacion", icon: <ReceiptLongIcon sx={{ width: "32px" }} />, permiso: "ventas.facturar" },
  { name: "Caja", link: "/caja", icon: <PointOfSaleIcon sx={{ width: "32px" }} />, permiso: "caja.historial" },
  { name: "Gastos", link: "/gastos", icon: <AttachMoneyIcon sx={{ width: "32px" }} /> },
  { name: "Actividad", link: "/actividad", icon: <HistoryIcon sx={{ width: "32px" }} />, permiso: "actividad.ver" },
  { name: "Usuarios", link: "/usuarios", icon: <GroupIcon sx={{ width: "32px" }} />, permiso: "usuarios.gestionarEmpleados" },
  { name: "Configuración", link: "/configuracion", icon: <SettingsIcon sx={{ width: "32px" }} />, permiso: "configuracion.editar" },
];

export const Navbar = () => {
  const [showText, setShowText] = useState<boolean>(false);
  const [cambiarClaveAbierto, setCambiarClaveAbierto] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const usuario = useSesion();

  const handleMouseEnter = () => {
    timeoutRef.current = setTimeout(() => {
      setShowText(true);
    }, 200);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setShowText(false);
  };

  const opcionesVisibles = menuOptions.filter((o) => !o.permiso || puede(usuario?.rol, o.permiso));

  const textoBoton = (texto: string) => (
    <Typography className="text" fontSize={"14px"} sx={{ display: "none", transitionDelay: "0.3s" }}>
      {showText ? texto : ""}
    </Typography>
  );

  return (
    <>
      <StyledNavbar datatype="Navbar" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
        <Box display={"flex"} flexDirection={"column"} gap={1}>
          {opcionesVisibles.map((button) => (
            <LinkButton
              key={button.name + "-menu"}
              className="button"
              pathname={pathname}
              button={button}
              onClick={() => {
                router.push(button.link);
              }}
            >
              {button.icon}
              {textoBoton(button.name)}
            </LinkButton>
          ))}
        </Box>

        {usuario && (
          <Box mt="auto" display={"flex"} flexDirection={"column"} gap={1} alignItems={"center"}>
            <Box display="flex" alignItems="center" gap={1} px={0.5}>
              <Avatar sx={{ width: 36, height: 36, fontSize: 16 }}>{usuario.nombre.charAt(0).toUpperCase()}</Avatar>
              {showText && (
                <Box>
                  <Typography fontSize="13px" fontWeight={500} noWrap maxWidth={90}>
                    {usuario.nombre}
                  </Typography>
                  <Typography fontSize="11px" color="text.secondary">
                    {ETIQUETA_ROL[usuario.rol]}
                  </Typography>
                </Box>
              )}
            </Box>
            <LinkButton className="button" pathname={pathname} button={{ link: "" }} onClick={() => setCambiarClaveAbierto(true)}>
              <KeyIcon sx={{ width: "32px" }} />
              {textoBoton("Cambiar mi clave")}
            </LinkButton>
            <LinkButton className="button" pathname={pathname} button={{ link: "" }} onClick={() => cerrarSesion()}>
              <SwitchAccountIcon sx={{ width: "32px" }} />
              {textoBoton("Cambiar usuario")}
            </LinkButton>
          </Box>
        )}
      </StyledNavbar>
      {usuario && (
        <DialogoCambiarClave abierto={cambiarClaveAbierto} rol={usuario.rol} onClose={() => setCambiarClaveAbierto(false)} />
      )}
    </>
  );
};
