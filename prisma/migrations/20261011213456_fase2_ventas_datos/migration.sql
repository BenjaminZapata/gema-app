-- Datos existentes: un renglón de pago por venta, ya facturado.
INSERT INTO `pagosventa` (`ventaId`, `medioId`, `monto`, `facturado`, `facturadoEn`)
  SELECT `id`, `mediosdepago`, `total`, true, `fecha` FROM `ventas` WHERE `mediosdepago` IS NOT NULL;

-- Subtotal sin descuento y costo histórico aproximado (costo actual del producto).
UPDATE `detalledeventas` d JOIN `productos` p ON p.`id` = d.`productocodigo`
  SET d.`subtotal` = d.`preciounitario` * d.`cantidad`,
      d.`costounitario` = p.`preciocompra`;
