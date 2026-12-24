import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Data cleanup: staff emails are now stored in lower case (see
 * common/utils/email.ts), so login and the duplicate check can match them
 * exactly. Lowercases existing emails, except where two accounts differ only
 * in letter case: those are left for an admin to sort out by hand.
 */
export class LowercaseUserEmails1798120000000 implements MigrationInterface {
    name = 'LowercaseUserEmails1798120000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`
            UPDATE "user" u SET email = lower(btrim(u.email))
            WHERE u.email <> lower(btrim(u.email))
              AND NOT EXISTS (
                SELECT 1 FROM "user" o WHERE o.id <> u.id AND lower(btrim(o.email)) = lower(btrim(u.email))
              )
        `);
    }

    public async down(): Promise<void> {
        // The original letter case is not kept, and lower case still logs in.
    }

}
