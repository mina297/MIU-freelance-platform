-- Apply the final decision's retention start to evidence from all prior attempts.
UPDATE "VerificationCase" v SET "evidenceDeleteAfter" = f."reviewedAt" + INTERVAL '30 days'
FROM (SELECT DISTINCT ON ("userId") "userId", "reviewedAt", status FROM "VerificationCase" ORDER BY "userId",attempt DESC) f
WHERE v."userId"=f."userId" AND f.status IN ('APPROVED','REJECTED') AND f."reviewedAt" IS NOT NULL;
