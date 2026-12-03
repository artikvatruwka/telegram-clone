-- Replace the per-room numeric seq with a createdAt timestamp cursor.

ALTER TABLE "rooms" ADD COLUMN "last_message_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "messages" DROP CONSTRAINT "messages_room_seq_uq";--> statement-breakpoint
DROP INDEX "messages_room_seq_idx";--> statement-breakpoint

-- Keep real spacing where possible, but push ties apart by 1 ms so the ISO timestamp clients
-- receive is strictly increasing per room and can act as a lossless cursor.
WITH RECURSIVE ordered AS (
	SELECT
		"id",
		"room_id",
		"created_at",
		ROW_NUMBER() OVER (PARTITION BY "room_id" ORDER BY "created_at", "seq") AS rn
	FROM "messages"
),
fixed AS (
	SELECT "id", "room_id", "created_at", rn, "created_at" AS new_created_at
	FROM ordered
	WHERE rn = 1
	UNION ALL
	SELECT
		o."id",
		o."room_id",
		o."created_at",
		o.rn,
		GREATEST(o."created_at", f.new_created_at + INTERVAL '1 millisecond') AS new_created_at
	FROM ordered AS o
	JOIN fixed AS f ON f."room_id" = o."room_id" AND f.rn + 1 = o.rn
)
UPDATE "messages" AS m
SET "created_at" = f.new_created_at
FROM fixed AS f
WHERE m."id" = f."id";--> statement-breakpoint

ALTER TABLE "room_members" ADD COLUMN "last_read_at" timestamp with time zone;--> statement-breakpoint
UPDATE "rooms" AS r
SET "last_message_at" = (
	SELECT MAX(m."created_at") FROM "messages" AS m WHERE m."room_id" = r."id"
);--> statement-breakpoint
UPDATE "room_members" AS rm
SET "last_read_at" = (
	SELECT m."created_at"
	FROM "messages" AS m
	WHERE m."room_id" = rm."room_id" AND m."seq" = rm."last_read_seq"
);--> statement-breakpoint

ALTER TABLE "messages" ADD CONSTRAINT "messages_room_created_uq" UNIQUE("room_id","created_at");--> statement-breakpoint
CREATE INDEX "messages_room_created_idx" ON "messages" USING btree ("room_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "messages" DROP COLUMN "seq";--> statement-breakpoint
ALTER TABLE "rooms" DROP COLUMN "last_seq";--> statement-breakpoint
ALTER TABLE "room_members" DROP COLUMN "last_read_seq";
