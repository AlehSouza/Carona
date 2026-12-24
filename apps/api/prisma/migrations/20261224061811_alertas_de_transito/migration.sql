-- CreateEnum
CREATE TYPE "RoadAlertType" AS ENUM ('ACCIDENT', 'TRAFFIC', 'HAZARD', 'CLOSURE', 'WORKS', 'FLOOD');

-- CreateTable
CREATE TABLE "RoadAlert" (
    "id" UUID NOT NULL,
    "type" "RoadAlertType" NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "reporterId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoadAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoadAlertVote" (
    "alertId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "present" BOOLEAN NOT NULL,

    CONSTRAINT "RoadAlertVote_pkey" PRIMARY KEY ("alertId","userId")
);

-- CreateIndex
CREATE INDEX "RoadAlert_expiresAt_idx" ON "RoadAlert"("expiresAt");

-- CreateIndex
CREATE INDEX "RoadAlert_reporterId_createdAt_idx" ON "RoadAlert"("reporterId", "createdAt");

-- AddForeignKey
ALTER TABLE "RoadAlert" ADD CONSTRAINT "RoadAlert_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadAlertVote" ADD CONSTRAINT "RoadAlertVote_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "RoadAlert"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadAlertVote" ADD CONSTRAINT "RoadAlertVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
