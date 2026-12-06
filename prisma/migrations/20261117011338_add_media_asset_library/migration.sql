/*
  Warnings:

  - A unique constraint covering the columns `[mediaAssetId]` on the table `Article` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "MediaOrigin" AS ENUM ('UPLOAD', 'EXTERNAL', 'AI_GENERATED');

-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "mediaAssetId" TEXT;

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "origin" "MediaOrigin" NOT NULL DEFAULT 'UPLOAD',
    "imageUrl" TEXT NOT NULL,
    "storagePath" TEXT,
    "originalImageUrl" TEXT,
    "sourcePageUrl" TEXT,
    "sourceName" TEXT,
    "creatorName" TEXT,
    "licenseName" TEXT,
    "licenseUrl" TEXT,
    "attributionText" TEXT,
    "altText" TEXT,
    "rightsVerified" BOOLEAN NOT NULL DEFAULT false,
    "verifiedAt" TIMESTAMP(3),
    "width" INTEGER,
    "height" INTEGER,
    "sizeBytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_imageUrl_key" ON "MediaAsset"("imageUrl");

-- CreateIndex
CREATE INDEX "MediaAsset_origin_createdAt_idx" ON "MediaAsset"("origin", "createdAt");

-- CreateIndex
CREATE INDEX "MediaAsset_rightsVerified_idx" ON "MediaAsset"("rightsVerified");

-- CreateIndex
CREATE UNIQUE INDEX "Article_mediaAssetId_key" ON "Article"("mediaAssetId");

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
