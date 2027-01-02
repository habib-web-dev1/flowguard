CREATE TABLE rules (
  project_id TEXT NOT NULL REFERENCES projects(id),
  id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  trigger_event TEXT NOT NULL CHECK (length(trim(trigger_event)) > 0),
  expected_event TEXT NOT NULL CHECK (length(trim(expected_event)) > 0),
  timeout_seconds INTEGER NOT NULL CHECK (timeout_seconds > 0),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  action TEXT NOT NULL DEFAULT 'open_incident' CHECK (action = 'open_incident'),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, id, version)
);

-- The trigger event supplies the reference and occurrence time in this project.
CREATE TABLE pending_checks (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  rule_version INTEGER NOT NULL,
  trigger_event_id TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'matched', 'failed')),
  created_at INTEGER NOT NULL,
  FOREIGN KEY (project_id, rule_id, rule_version) REFERENCES rules(project_id, id, version),
  FOREIGN KEY (project_id, trigger_event_id) REFERENCES events(project_id, event_id),
  UNIQUE (project_id, rule_id, trigger_event_id),
  UNIQUE (project_id, id, status)
);
CREATE INDEX pending_checks_due_idx ON pending_checks(due_at, id) WHERE status = 'pending';
CREATE INDEX pending_checks_trigger_idx ON pending_checks(project_id, trigger_event_id);

-- The composite reference keeps incident evidence tied to a failed check.
CREATE TABLE incidents (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL,
  check_id TEXT NOT NULL UNIQUE,
  check_status TEXT NOT NULL DEFAULT 'failed' CHECK (check_status = 'failed'),
  opened_at INTEGER NOT NULL,
  FOREIGN KEY (project_id, check_id, check_status) REFERENCES pending_checks(project_id, id, status)
);
CREATE INDEX incidents_project_idx ON incidents(project_id, opened_at);
