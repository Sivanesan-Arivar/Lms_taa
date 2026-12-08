-- The public welcome website's content and design: a single row, owned by the platform.
CREATE TABLE "site_content" (
    "id" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "updated_by_user_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "site_content_pkey" PRIMARY KEY ("id")
);
