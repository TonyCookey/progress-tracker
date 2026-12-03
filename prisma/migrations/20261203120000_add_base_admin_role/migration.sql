-- Additive: new role, no existing rows change.
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'BASE_ADMIN';
