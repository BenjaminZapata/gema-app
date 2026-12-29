-- AlterTable
ALTER TABLE `mediosdepago` ADD COLUMN `esCuentaCorriente` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `ventas` ADD COLUMN `clienteId` INTEGER NULL;

-- CreateTable
CREATE TABLE `clientes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(191) NOT NULL,
    `telefono` VARCHAR(50) NOT NULL,
    `email` VARCHAR(191) NULL,
    `limiteCredito` INTEGER NOT NULL DEFAULT 0,
    `saldo` INTEGER NOT NULL DEFAULT 0,
    `estado` ENUM('ACTIVO', 'SUSPENDIDO') NOT NULL DEFAULT 'ACTIVO',
    `deudaDesde` DATETIME(3) NULL,
    `ultimoPagoEn` DATETIME(3) NULL,
    `ultimoMovimientoEn` DATETIME(3) NULL,
    `creadoEn` DATETIME(3) NOT NULL,
    `creadoPorId` INTEGER NULL,

    INDEX `clientes_nombre_idx`(`nombre`),
    INDEX `clientes_telefono_idx`(`telefono`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `movimientoscliente` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clienteId` INTEGER NOT NULL,
    `tipo` ENUM('COMPRA', 'PAGO', 'AJUSTE', 'ANULACION') NOT NULL,
    `monto` INTEGER NOT NULL,
    `saldoNuevo` INTEGER NOT NULL,
    `ventaId` INTEGER NULL,
    `medioId` INTEGER NULL,
    `cajaId` INTEGER NULL,
    `observacion` VARCHAR(255) NULL,
    `usuarioId` INTEGER NOT NULL,
    `fecha` DATETIME(3) NOT NULL,

    INDEX `movimientoscliente_clienteId_fecha_idx`(`clienteId`, `fecha`),
    INDEX `movimientoscliente_cajaId_idx`(`cajaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_clienteId_fkey` FOREIGN KEY (`clienteId`) REFERENCES `clientes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clientes` ADD CONSTRAINT `clientes_creadoPorId_fkey` FOREIGN KEY (`creadoPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscliente` ADD CONSTRAINT `movimientoscliente_clienteId_fkey` FOREIGN KEY (`clienteId`) REFERENCES `clientes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscliente` ADD CONSTRAINT `movimientoscliente_ventaId_fkey` FOREIGN KEY (`ventaId`) REFERENCES `ventas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscliente` ADD CONSTRAINT `movimientoscliente_medioId_fkey` FOREIGN KEY (`medioId`) REFERENCES `mediosdepago`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscliente` ADD CONSTRAINT `movimientoscliente_cajaId_fkey` FOREIGN KEY (`cajaId`) REFERENCES `cajas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscliente` ADD CONSTRAINT `movimientoscliente_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
