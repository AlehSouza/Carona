-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('SCHEDULED', 'STARTED', 'CANCELLED', 'FAILED');

-- AlterTable
ALTER TABLE "PaymentMethod" ADD COLUMN     "country" CHAR(2);

-- AlterTable
ALTER TABLE "Ride" ADD COLUMN     "scheduledFor" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Reservation" (
    "id" UUID NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'SCHEDULED',
    "passengerId" UUID NOT NULL,
    "categoryCode" "CategoryCode" NOT NULL,
    "paymentMethodId" UUID NOT NULL,
    "idempotencyKey" UUID NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "originLat" DOUBLE PRECISION NOT NULL,
    "originLng" DOUBLE PRECISION NOT NULL,
    "originLabel" TEXT NOT NULL,
    "originAddress" TEXT NOT NULL,
    "destLat" DOUBLE PRECISION NOT NULL,
    "destLng" DOUBLE PRECISION NOT NULL,
    "destLabel" TEXT NOT NULL,
    "destAddress" TEXT NOT NULL,
    "distanceM" INTEGER NOT NULL,
    "durationS" INTEGER NOT NULL,
    "polyline" TEXT NOT NULL,
    "fareCents" INTEGER NOT NULL,
    "commissionBps" INTEGER NOT NULL,
    "rideId" UUID,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_rideId_key" ON "Reservation"("rideId");

-- CreateIndex
CREATE INDEX "Reservation_passengerId_scheduledFor_idx" ON "Reservation"("passengerId", "scheduledFor");

-- CreateIndex
CREATE INDEX "Reservation_status_scheduledFor_idx" ON "Reservation"("status", "scheduledFor");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_passengerId_idempotencyKey_key" ON "Reservation"("passengerId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_passengerId_fkey" FOREIGN KEY ("passengerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_categoryCode_fkey" FOREIGN KEY ("categoryCode") REFERENCES "RideCategory"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "Ride"("id") ON DELETE SET NULL ON UPDATE CASCADE;
