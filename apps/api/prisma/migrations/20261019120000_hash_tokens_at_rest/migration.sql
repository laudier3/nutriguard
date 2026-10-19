-- Tokens (refresh e sessões) passam a ser armazenados como SHA-256 hex em vez
-- de texto puro (mitiga roubo de sessões via acesso direto ao banco).
-- Como todo lookup no código agora faz hash do token apresentado antes de
-- consultar, converter as linhas existentes mantém as sessões ativas.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

UPDATE "RefreshToken" SET "token" = encode(digest("token", 'sha256'), 'hex');
UPDATE "Session" SET "token" = encode(digest("token", 'sha256'), 'hex');
