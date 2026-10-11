/**
 * Client-facing fixture actor credentials (emails + passwords).
 * Does NOT load or expose the service-role key.
 */

import {
  FIXTURE_ACTORS,
  FIXTURE_EMAILS,
  FIXTURE_IDS,
  type FixtureActor,
} from "../fixtures/auth-fixture-spec"

export type { FixtureActor }
export { FIXTURE_ACTORS, FIXTURE_EMAILS, FIXTURE_IDS }

const ACTOR_PASSWORD_ENV: Record<FixtureActor, string> = {
  student_a: "TEST_STUDENT_A_PASSWORD",
  student_b: "TEST_STUDENT_B_PASSWORD",
  instructor_a: "TEST_INSTRUCTOR_A_PASSWORD",
  instructor_b: "TEST_INSTRUCTOR_B_PASSWORD",
  admin: "TEST_ADMIN_PASSWORD",
}

export type FixtureActorCredentials = {
  actor: FixtureActor
  email: string
  password: string
  userId: string
}

/**
 * Passwords for signInWithPassword in client-role tests.
 * Never returns or accepts a service-role key.
 */
export function loadFixtureActorCredentials(actor: FixtureActor): FixtureActorCredentials {
  if (!(FIXTURE_ACTORS as readonly string[]).includes(actor)) {
    throw new Error(`Unknown fixture actor: ${actor}`)
  }

  const shared = process.env.PPC_RLS_FIXTURE_PASSWORD?.trim()
  const specific = process.env[ACTOR_PASSWORD_ENV[actor]]?.trim()
  const password = specific || shared

  if (!password || password.length < 8) {
    throw new Error(
      `Missing password for ${actor}. Set ${ACTOR_PASSWORD_ENV[actor]} or PPC_RLS_FIXTURE_PASSWORD.`,
    )
  }

  return {
    actor,
    email: FIXTURE_EMAILS[actor],
    password,
    userId: FIXTURE_IDS.users[actor],
  }
}
