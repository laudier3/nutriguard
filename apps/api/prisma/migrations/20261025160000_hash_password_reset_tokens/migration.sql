-- Tokens de recuperação de senha passam a ser armazenados como SHA-256 hex
-- (mesmo padrão de RefreshToken/Session em 20261019120000_hash_tokens_at_rest).
-- O lookup no código faz hash do token apresentado antes de consultar;
-- converter as linhas existentes mantém ativos os links de recuperação
-- que ainda não expiraram.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

UPDATE "User" SET "resetPasswordToken" = encode(digest("resetPasswordToken", 'sha256'), 'hex')
WHERE "resetPasswordToken" IS NOT NULL;
