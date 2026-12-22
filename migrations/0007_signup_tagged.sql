-- Whether Buttondown accepted the campaign fields for a signup (1), or the Worker had to
-- sign the person up without them (0). NULL = no campaign fields were sent (older rows).
ALTER TABLE signups ADD COLUMN tagged INTEGER;
