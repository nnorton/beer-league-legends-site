-- Campaign tagging: physical (the poster, print) vs digital, with the UTM source, medium and
-- campaign that were also sent to Buttondown. Signups before this have no UTM data; they all
-- came through the website, so they're digital (the poster form's are physical).
ALTER TABLE signups ADD COLUMN channel TEXT;
ALTER TABLE signups ADD COLUMN utm_source TEXT;
ALTER TABLE signups ADD COLUMN utm_medium TEXT;
ALTER TABLE signups ADD COLUMN utm_campaign TEXT;
UPDATE signups SET channel = 'physical', utm_source = 'poster', utm_medium = 'print', utm_campaign = 'poster' WHERE source = 'poster';
UPDATE signups SET channel = 'digital' WHERE channel IS NULL;
CREATE INDEX signups_channel ON signups (channel, created_at);
