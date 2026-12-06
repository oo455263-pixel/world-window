-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "originalAssetId" TEXT;

-- CreateIndex
CREATE INDEX "MediaAsset_originalAssetId_idx" ON "MediaAsset"("originalAssetId");

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_originalAssetId_fkey" FOREIGN KEY ("originalAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
