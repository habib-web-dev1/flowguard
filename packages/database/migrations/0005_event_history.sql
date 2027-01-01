CREATE INDEX events_project_time_idx ON events(project_id, occurred_at DESC, event_id DESC);
CREATE INDEX events_project_reference_time_idx ON events(project_id, reference_id, occurred_at DESC, event_id DESC);
