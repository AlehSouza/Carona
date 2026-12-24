-- AlterTable
ALTER TABLE "RoadAlert" ADD COLUMN     "publishedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RoadAlertVote" ADD COLUMN     "votedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
