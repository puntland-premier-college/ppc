/**
 * Vitest setup: load gitignored local env files into process.env
 * without overriding shell-provided variables. Never logs secrets.
 */
import { ensureLocalSecurityEnvLoaded } from "./load-local-env"

ensureLocalSecurityEnvLoaded()
