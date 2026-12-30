-- Better Auth dates use Unix milliseconds.
CREATE TABLE "user" (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  image TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE session (
  id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX session_user_idx ON session(user_id);
CREATE INDEX session_expiry_idx ON session(expires_at);

CREATE TABLE account (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at INTEGER,
  refresh_token_expires_at INTEGER,
  scope TEXT,
  password TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (provider_id, account_id)
);
CREATE INDEX account_user_idx ON account(user_id);

CREATE TABLE verification (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX verification_identifier_idx ON verification(identifier);
CREATE INDEX verification_expiry_idx ON verification(expires_at);

CREATE TABLE workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  owner_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX workspace_owner_idx ON workspaces(owner_id);

CREATE TABLE memberships (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX membership_user_idx ON memberships(user_id, workspace_id);
CREATE UNIQUE INDEX membership_owner_idx ON memberships(workspace_id) WHERE role = 'owner';

CREATE TRIGGER workspace_create_owner AFTER INSERT ON workspaces
BEGIN
  INSERT INTO memberships VALUES (NEW.id, NEW.owner_id, 'owner', NEW.created_at);
END;

CREATE TRIGGER workspace_transfer_owner AFTER UPDATE OF owner_id ON workspaces
WHEN NEW.owner_id <> OLD.owner_id
BEGIN
  UPDATE memberships SET role = 'editor'
    WHERE workspace_id = NEW.id AND user_id = OLD.owner_id;
  INSERT INTO memberships VALUES (NEW.id, NEW.owner_id, 'owner', NEW.updated_at)
    ON CONFLICT(workspace_id, user_id) DO UPDATE SET role = 'owner';
END;

CREATE TRIGGER membership_keep_owner BEFORE DELETE ON memberships
WHEN OLD.role = 'owner' AND EXISTS (SELECT 1 FROM workspaces WHERE id = OLD.workspace_id)
BEGIN
  SELECT RAISE(ABORT, 'Workspace requires an owner');
END;

CREATE TRIGGER membership_check_insert BEFORE INSERT ON memberships
WHEN (NEW.role = 'owner') <> (NEW.user_id = (SELECT owner_id FROM workspaces WHERE id = NEW.workspace_id))
BEGIN
  SELECT RAISE(ABORT, 'Owner mismatch');
END;

CREATE TRIGGER membership_check_update BEFORE UPDATE ON memberships
WHEN NEW.workspace_id <> OLD.workspace_id OR NEW.user_id <> OLD.user_id
  OR (NEW.role = 'owner') <> (NEW.user_id = (SELECT owner_id FROM workspaces WHERE id = NEW.workspace_id))
BEGIN
  SELECT RAISE(ABORT, 'Invalid membership change');
END;
