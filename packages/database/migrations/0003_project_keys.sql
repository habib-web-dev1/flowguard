CREATE TABLE project_keys (
  project_id TEXT PRIMARY KEY NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  digest TEXT UNIQUE CHECK (digest IS NULL OR length(digest) = 64),
  version INTEGER NOT NULL CHECK (version > 0),
  actor_id TEXT NOT NULL,
  changed_at INTEGER NOT NULL
);

CREATE TABLE project_key_audit (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('issue', 'rotate', 'revoke')),
  changed_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, version)
);

CREATE TRIGGER project_key_issued AFTER INSERT ON project_keys
BEGIN
  INSERT INTO project_key_audit VALUES (NEW.project_id, NEW.version, NEW.actor_id, 'issue', NEW.changed_at);
END;

CREATE TRIGGER project_key_changed AFTER UPDATE ON project_keys
BEGIN
  INSERT INTO project_key_audit VALUES (NEW.project_id, NEW.version, NEW.actor_id,
    CASE WHEN NEW.digest IS NULL THEN 'revoke' WHEN OLD.digest IS NULL THEN 'issue' ELSE 'rotate' END,
    NEW.changed_at);
END;
