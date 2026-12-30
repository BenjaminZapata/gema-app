-- AlterTable
ALTER TABLE `detalledeventas` ADD COLUMN `costounitario` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `descuentoCentesimos` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `subtotal` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `ventas` ADD COLUMN `anuladaEn` DATETIME(3) NULL,
    ADD COLUMN `anuladaPorId` INTEGER NULL,
    ADD COLUMN `estado` ENUM('ACTIVA', 'ANULADA') NOT NULL DEFAULT 'ACTIVA',
    ADD COLUMN `facturaCuitRazon` VARCHAR(191) NULL,
    ADD COLUMN `facturaEmail` VARCHAR(191) NULL,
    ADD COLUMN `modificadaEn` DATETIME(3) NULL,
    ADD COLUMN `modificadaPorId` INTEGER NULL,
    ADD COLUMN `motivoAnulacion` VARCHAR(255) NULL,
    ADD COLUMN `requiereNotaCredito` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `solicitaFactura` BOOLEAN NOT NULL DEFAULT false,
    MODIFY `mediosdepago` INTEGER NULL;

-- CreateTable
CREATE TABLE `pagosventa` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ventaId` INTEGER NOT NULL,
    `medioId` INTEGER NOT NULL,
    `monto` INTEGER NOT NULL,
    `facturado` BOOLEAN NOT NULL DEFAULT false,
    `facturadoEn` DATETIME(3) NULL,
    `facturadoPorId` INTEGER NULL,

    INDEX `pagosventa_ventaId_idx`(`ventaId`),
    INDEX `pagosventa_facturado_medioId_idx`(`facturado`, `medioId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_anuladaPorId_fkey` FOREIGN KEY (`anuladaPorId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ventas` ADD CONSTRAINT `ventas_modificadaPorId_fkey` FOREIGN KEY (`modificadaPorId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagosventa` ADD CONSTRAINT `pagosventa_ventaId_fkey` FOREIGN KEY (`ventaId`) REFERENCES `ventas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagosventa` ADD CONSTRAINT `pagosventa_medioId_fkey` FOREIGN KEY (`medioId`) REFERENCES `mediosdepago`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagosventa` ADD CONSTRAINT `pagosventa_facturadoPorId_fkey` FOREIGN KEY (`facturadoPorId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
