import { useState } from "react";
import { Box, TableCell, TableRow, Tooltip, Typography } from "@mui/material";
import {
  AutoDelete,
  Storefront,
  ProductionQuantityLimits,
} from "@mui/icons-material";
import { DarDeBajaDialog } from "./dialogs/DeleteProductDialog";
import { DialogoAjustarStock } from "./dialogs/DialogoAjustarStock";
import { DialogoMovimientos } from "./dialogs/DialogoMovimientos";
import { usePermiso } from "@/hooks/useSesion";
import { ExpirationFunctionTypes, ProductTypes } from "@/types/CommonTypes";
import { useAppSelector } from "@/hooks/reduxHooks";
import {
  getDate,
  getExpirationDate,
  getLastModification,
} from "@/utils/Functions";
import { ModifyProductDialog } from "./dialogs/ModifyProductDialog";
import { ProductInfo } from "./ProductInfo";

interface ProductRowProps {
  product: ProductTypes;
}

export const ProductRow = ({ product }: ProductRowProps) => {
  const [modifyProductOpen, setModifyProductOpen] = useState<boolean>(false);
  const puedeVerMovimientos = usePermiso("stock.verMovimientos");
  const { categories, suppliers } = useAppSelector((state) => state.productos);
  const isExpired: ExpirationFunctionTypes = getExpirationDate(product);

  const {
    categoria,
    fechamodificacion,
    fechavencimiento,
    id,
    nombre,
    observaciones,
    preciocompra,
    precioventa,
    proveedor,
    stock,
    stockminimo,
    tiendaonline,
  } = product;

  return (
    <>
      <TableRow
        hover
        data-name="ProductRow"
        sx={(theme) => ({
          height: theme.spacing(7),
          "& .MuiTableCell-root": {
            borderBottom: "none",
            color:
              stock == 0
                ? theme.palette.text.disabled
                : theme.palette.common.black,
          },
        })}
      >
        <TableCell sx={{ borderLeft: "none" }}>{id}</TableCell>
        <TableCell>
          <Box alignItems={"center"} display={"flex"} gap={1}>
            {" "}
            <Box
              width={"max-content"}
              sx={{ textWrap: "wrap" }}
            >
              {nombre}
            </Box>
            <Box alignItems={"center"} display={"flex"} gap={0.5}>
              {Number(tiendaonline) == 1 ? (
                <Tooltip
                  disableInteractive
                  title={"Disponible en tienda online"}
                >
                  <Storefront fontSize="small" color="success" />
                </Tooltip>
              ) : null}
              {stockminimo >= stock ? (
                <Tooltip
                  disableInteractive
                  title={stock == 0 ? "Sin stock" : "Stock bajo"}
                >
                  <ProductionQuantityLimits
                    color={stock == 0 ? "error" : "warning"}
                    fontSize="small"
                  />
                </Tooltip>
              ) : null}
              {fechavencimiento && isExpired.expiresSoon ? (
                <Tooltip disableInteractive title={isExpired.message}>
                  <AutoDelete fontSize="small" color={isExpired.color} />
                </Tooltip>
              ) : null}
            </Box>
          </Box>
        </TableCell>
        <TableCell>
          {categories.find((c) => c.id === categoria)?.nombre}
        </TableCell>
        <TableCell sx={{ textAlign: "center" }}>$ {precioventa}</TableCell>
        <TableCell sx={{ textAlign: "center" }}>{stock}</TableCell>
        <TableCell>
          {fechamodificacion && (
            <Tooltip
              disableInteractive
              title={getDate(String(fechamodificacion))}
            >
              <Typography fontSize={"14px"}>
                {getLastModification(String(fechamodificacion))}
              </Typography>
            </Tooltip>
          )}
        </TableCell>
        <TableCell sx={(theme) => ({ width: theme.spacing(24) })}>
          <Box display={"flex"} justifyContent={"center"} gap={1}>
            <ModifyProductDialog
              open={modifyProductOpen}
              product={product}
              setOpen={setModifyProductOpen}
            />
            <ProductInfo
              observaciones={observaciones}
              preciocompra={preciocompra}
              proveedor={proveedor}
              suppliers={suppliers}
            />
            <DialogoAjustarStock producto={product} />
            {puedeVerMovimientos && <DialogoMovimientos producto={product} />}
            <DarDeBajaDialog product={product} />
          </Box>
        </TableCell>
      </TableRow>
    </>
  );
};
