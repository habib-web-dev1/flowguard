-- Older rules have no recorded author. New drafts identify the signed-in actor.
ALTER TABLE rules ADD COLUMN created_by TEXT;
