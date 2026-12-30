-- AlterTable
ALTER TABLE `gastos` ADD COLUMN `afectaCaja` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `cajaId` INTEGER NULL,
    ADD COLUMN `medioId` INTEGER NULL;

-- AlterTable
ALTER TABLE `mediosdepago` ADD COLUMN `esEfectivo` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `pagosventa` ADD COLUMN `cajaId` INTEGER NULL;

-- CreateTable
CREATE TABLE `cajas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `abiertaEn` DATETIME(3) NOT NULL,
    `abiertaPorId` INTEGER NULL,
    `fondoInicial` INTEGER NOT NULL,
    `ajusteApertura` INTEGER NOT NULL DEFAULT 0,
    `abiertaUnica` INTEGER NULL,
    `cerradaEn` DATETIME(3) NULL,
    `cerradaPorId` INTEGER NULL,
    `esperado` INTEGER NULL,
    `contado` INTEGER NULL,
    `diferencia` INTEGER NULL,
    `motivoDiferencia` VARCHAR(255) NULL,
    `quedaParaManana` INTEGER NULL,

    UNIQUE INDEX `cajas_abiertaUnica_key`(`abiertaUnica`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `movimientoscaja` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cajaId` INTEGER NULL,
    `tipo` ENUM('INGRESO', 'RETIRO', 'RETIRO_CIERRE', 'DEVOLUCION') NOT NULL,
    `monto` INTEGER NOT NULL,
    `motivo` VARCHAR(255) NOT NULL,
    `usuarioId` INTEGER NOT NULL,
    `fecha` DATETIME(3) NOT NULL,
    `ventaId` INTEGER NULL,

    INDEX `movimientoscaja_cajaId_idx`(`cajaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `configuracion` (
    `clave` VARCHAR(50) NOT NULL,
    `valor` VARCHAR(255) NOT NULL,

    PRIMARY KEY (`clave`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `pagosventa_cajaId_idx` ON `pagosventa`(`cajaId`);

-- AddForeignKey
ALTER TABLE `gastos` ADD CONSTRAINT `gastos_medioId_fkey` FOREIGN KEY (`medioId`) REFERENCES `mediosdepago`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gastos` ADD CONSTRAINT `gastos_cajaId_fkey` FOREIGN KEY (`cajaId`) REFERENCES `cajas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagosventa` ADD CONSTRAINT `pagosventa_cajaId_fkey` FOREIGN KEY (`cajaId`) REFERENCES `cajas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cajas` ADD CONSTRAINT `cajas_abiertaPorId_fkey` FOREIGN KEY (`abiertaPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cajas` ADD CONSTRAINT `cajas_cerradaPorId_fkey` FOREIGN KEY (`cerradaPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscaja` ADD CONSTRAINT `movimientoscaja_cajaId_fkey` FOREIGN KEY (`cajaId`) REFERENCES `cajas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscaja` ADD CONSTRAINT `movimientoscaja_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientoscaja` ADD CONSTRAINT `movimientoscaja_ventaId_fkey` FOREIGN KEY (`ventaId`) REFERENCES `ventas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
