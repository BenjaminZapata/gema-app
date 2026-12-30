-- AlterTable
ALTER TABLE `productos` ADD COLUMN `activo` BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE `movimientosstock` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `productoId` VARCHAR(191) NOT NULL,
    `tipo` ENUM('VENTA', 'ANULACION', 'INGRESO', 'RECUENTO', 'ROTURA_PERDIDA', 'CORRECCION', 'ALTA') NOT NULL,
    `cantidad` INTEGER NOT NULL,
    `stockAnterior` INTEGER NOT NULL,
    `stockNuevo` INTEGER NOT NULL,
    `usuarioId` INTEGER NOT NULL,
    `fecha` DATETIME(3) NOT NULL,
    `ventaId` INTEGER NULL,
    `observacion` VARCHAR(255) NULL,

    INDEX `movimientosstock_productoId_fecha_idx`(`productoId`, `fecha`),
    INDEX `movimientosstock_tipo_fecha_idx`(`tipo`, `fecha`),
    INDEX `movimientosstock_ventaId_idx`(`ventaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `actividad` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATETIME(3) NOT NULL,
    `usuarioId` INTEGER NOT NULL,
    `productoId` VARCHAR(191) NOT NULL,
    `accion` ENUM('ALTA', 'MODIFICACION', 'BAJA', 'REACTIVACION') NOT NULL,
    `campo` VARCHAR(50) NULL,
    `valorAnterior` VARCHAR(255) NULL,
    `valorNuevo` VARCHAR(255) NULL,

    INDEX `actividad_fecha_idx`(`fecha`),
    INDEX `actividad_usuarioId_fecha_idx`(`usuarioId`, `fecha`),
    INDEX `actividad_productoId_fecha_idx`(`productoId`, `fecha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `movimientosstock` ADD CONSTRAINT `movimientosstock_productoId_fkey` FOREIGN KEY (`productoId`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientosstock` ADD CONSTRAINT `movimientosstock_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientosstock` ADD CONSTRAINT `movimientosstock_ventaId_fkey` FOREIGN KEY (`ventaId`) REFERENCES `ventas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `actividad` ADD CONSTRAINT `actividad_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `actividad` ADD CONSTRAINT `actividad_productoId_fkey` FOREIGN KEY (`productoId`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
