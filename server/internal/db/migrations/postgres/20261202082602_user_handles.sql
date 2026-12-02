-- Modify "users" table
ALTER TABLE "users" ADD COLUMN "handle" character varying NULL;
-- Create index "users_handle_key" to table: "users"
CREATE UNIQUE INDEX "users_handle_key" ON "users" ("handle");
