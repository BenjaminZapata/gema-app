-- Medio en efectivo
UPDATE `mediosdepago` SET `esEfectivo` = true WHERE UPPER(TRIM(`nombre`)) = 'EFECTIVO';

-- Hora de cierre por defecto
INSERT INTO `configuracion` (`clave`, `valor`) VALUES ('horaCierre', '20:30');

-- Caja histórica: absorbe los pagos en efectivo anteriores al control de caja (sin usuario: la crea el sistema).
INSERT INTO `cajas` (`abiertaEn`, `abiertaPorId`, `fondoInicial`, `ajusteApertura`, `abiertaUnica`, `cerradaEn`, `cerradaPorId`,
                     `esperado`, `contado`, `diferencia`, `motivoDiferencia`, `quedaParaManana`)
  SELECT MIN(v.`fecha`), NULL, 0, 0, NULL, NOW(3), NULL, 0, 0, 0, 'Caja histórica: ventas anteriores al control de caja', 0
  FROM `pagosventa` p
  JOIN `mediosdepago` m ON m.`id` = p.`medioId`
  JOIN `ventas` v ON v.`id` = p.`ventaId`
  WHERE m.`esEfectivo` = true
  HAVING COUNT(*) > 0;

UPDATE `pagosventa` p JOIN `mediosdepago` m ON m.`id` = p.`medioId`
  SET p.`cajaId` = (SELECT MAX(`id`) FROM `cajas`)
  WHERE m.`esEfectivo` = true AND p.`cajaId` IS NULL;

-- Gastos existentes: el medio de pago estaba al principio de Observaciones ("EFECTIVO" o "EFECTIVO - ...").
UPDATE `gastos` g JOIN `mediosdepago` m
  ON UPPER(TRIM(g.`observaciones`)) = UPPER(TRIM(m.`nombre`))
  OR UPPER(g.`observaciones`) LIKE CONCAT(UPPER(TRIM(m.`nombre`)), ' - %')
  SET g.`medioId` = m.`id`
  WHERE g.`medioId` IS NULL;
