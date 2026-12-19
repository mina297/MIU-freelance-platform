-- Only safe provider references and masked card information. No PAN, CVC or expiry.
ALTER TABLE "Payment" ADD COLUMN "stripeTransactionId" TEXT,
  ADD COLUMN "paidAt" TIMESTAMP(3),
  ADD COLUMN "paymentDetails" JSONB;
