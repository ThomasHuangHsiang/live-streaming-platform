-- CreateTable
CREATE TABLE `LoyaltyPoint` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `streamerId` INTEGER NOT NULL,
    `points` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `LoyaltyPoint_userId_streamerId_key`(`userId`, `streamerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `LoyaltyPoint` ADD CONSTRAINT `LoyaltyPoint_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LoyaltyPoint` ADD CONSTRAINT `LoyaltyPoint_streamerId_fkey` FOREIGN KEY (`streamerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
