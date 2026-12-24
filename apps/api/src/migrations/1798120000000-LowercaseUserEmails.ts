import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Data cleanup: staff emails are now stored in lower case (see
 * common/utils/email.ts), so login and the duplicate check can match them
 * exactly.
 *
 * 1. A removed (soft-deleted) account whose email clashes in letter case with
 *    another account gets a "removed-<id>-" prefix, so the email belongs to
 *    the other account.
 * 2. Every other email is lowercased, except where two live accounts differ
 *    only in letter case. Those are printed for an admin to sort out; they
 *    still log in, since login falls back to the one account that matches.
 */
export class LowercaseUserEmails1798120000000 implements MigrationInterface {
    name = 'LowercaseUserEmails1798120000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`
            UPDATE "user" d SET email = 'removed-' || d.id || '-' || d.email
            WHERE d.deleted_at IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM "user" o WHERE o.id <> d.id AND lower(btrim(o.email)) = lower(btrim(d.email))
              )
        `);
        await queryRunner.query(`
            UPDATE "user" u SET email = lower(btrim(u.email))
            WHERE u.email <> lower(btrim(u.email))
              AND NOT EXISTS (
                SELECT 1 FROM "user" o WHERE o.id <> u.id AND lower(btrim(o.email)) = lower(btrim(u.email))
              )
        `);
        const left: { id: string; email: string }[] = await queryRunner.query(`
            SELECT id, email FROM "user" u
            WHERE u.email <> lower(btrim(u.email)) AND u.deleted_at IS NULL
        `);
        for (const row of left) {
            // eslint-disable-next-line no-console -- a note for whoever runs the migration
            console.warn(`LowercaseUserEmails: left as it was (another account has it in another letter case): ${row.id}`);
        }
    }

    public async down(): Promise<void> {
        // The original letter case is not kept, and lower case still logs in.
    }

}
