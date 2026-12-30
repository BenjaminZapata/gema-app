-- Medio "Cuenta Corriente": se marca el existente o se crea.
UPDATE `mediosdepago` SET `esCuentaCorriente` = true WHERE UPPER(TRIM(`nombre`)) IN ('CUENTA CORRIENTE', 'CTA CTE', 'CTA. CTE.');

INSERT INTO `mediosdepago` (`nombre`, `observaciones`, `esEfectivo`, `esCuentaCorriente`)
  SELECT 'CUENTA CORRIENTE', 'Venta a cuenta de un cliente', false, true
  FROM DUAL
  WHERE NOT EXISTS (SELECT 1 FROM `mediosdepago` WHERE `esCuentaCorriente` = true);
