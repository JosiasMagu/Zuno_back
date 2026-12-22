-- The language the person uses the app in, for the push notifications sent
-- to them. Kept up to date from the app's Accept-Language header.
ALTER TABLE "User" ADD COLUMN "language" VARCHAR(2) NOT NULL DEFAULT 'pt';
