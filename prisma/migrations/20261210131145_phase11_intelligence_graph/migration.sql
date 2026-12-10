-- CreateTable
CREATE TABLE "IntelligenceLink" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" INTEGER NOT NULL,
    "relation" TEXT NOT NULL,
    "reason" TEXT,
    "confidence" DOUBLE PRECISION,
    "source" TEXT NOT NULL DEFAULT 'ai_inferred',
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntelligenceLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IntelligenceLink_userId_sourceType_sourceId_idx" ON "IntelligenceLink"("userId", "sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "IntelligenceLink_userId_targetType_targetId_idx" ON "IntelligenceLink"("userId", "targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "IntelligenceLink_userId_sourceType_sourceId_targetType_targ_key" ON "IntelligenceLink"("userId", "sourceType", "sourceId", "targetType", "targetId", "relation");

-- AddForeignKey
ALTER TABLE "IntelligenceLink" ADD CONSTRAINT "IntelligenceLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
