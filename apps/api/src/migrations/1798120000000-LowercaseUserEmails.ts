import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Data cleanup: staff emails are now stored in lower case (see
 * common/utils/email.ts), so login and the duplicate check match them exactly.
 *
 * Where several accounts have one email in different letter case, the oldest
 * live account keeps it (lowercased) and every other one gets it with a
 * "duplicate-<id>-" prefix, printed here for an admin to sort out (that
 * account logs in again once an admin gives it its own email). Every other
 * email is lowercased.
 */
export class LowercaseUserEmails1798120000000 implements MigrationInterface {
    name = 'LowercaseUserEmails1798120000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        const renamed: { id: string }[] = await queryRunner.query(`
            WITH ranked AS (
                SELECT id, row_number() OVER (
                    PARTITION BY lower(btrim(email))
                    ORDER BY (deleted_at IS NOT NULL), created_at, id
                ) AS n
                FROM "user"
            )
            UPDATE "user" u SET email = 'duplicate-' || u.id || '-' || lower(btrim(u.email))
            FROM ranked r
            WHERE r.id = u.id AND r.n > 1
            RETURNING u.id
        `);
        await queryRunner.query(`
            UPDATE "user" SET email = lower(btrim(email)) WHERE email <> lower(btrim(email))
        `);
        for (const row of renamed) {
            // eslint-disable-next-line no-console -- a note for whoever runs the migration
            console.warn(`LowercaseUserEmails: account ${row.id} shared its email with another in different letter case; it was given a "duplicate-" email`);
        }
    }

    public async down(): Promise<void> {
        // The original letter case is not kept, and lower case still logs in.
    }

}
