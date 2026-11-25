-- CreateTable
CREATE TABLE `Raffle` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `streamId` INTEGER NOT NULL,
    `prize` VARCHAR(100) NOT NULL,
    `eligibility` ENUM('VIEWERS', 'SUBSCRIBERS', 'KEYWORD') NOT NULL,
    `keyword` VARCHAR(30) NULL,
    `subMultiplier` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('OPEN', 'DRAWN', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `winnerId` INTEGER NULL,
    `candidateCount` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `drawnAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RaffleEntry` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `raffleId` INTEGER NOT NULL,
    `userId` INTEGER NOT NULL,

    UNIQUE INDEX `RaffleEntry_raffleId_userId_key`(`raffleId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Raffle` ADD CONSTRAINT `Raffle_streamId_fkey` FOREIGN KEY (`streamId`) REFERENCES `Stream`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Raffle` ADD CONSTRAINT `Raffle_winnerId_fkey` FOREIGN KEY (`winnerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RaffleEntry` ADD CONSTRAINT `RaffleEntry_raffleId_fkey` FOREIGN KEY (`raffleId`) REFERENCES `Raffle`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RaffleEntry` ADD CONSTRAINT `RaffleEntry_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
