import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Data cleanup: staff emails are now stored in lower case (see
 * common/utils/email.ts), so login and the duplicate check match them exactly.
 *
 * Lowercasing is done here in JavaScript, the same way as normalizeEmail
 * (trim, then toLowerCase), so non-ASCII letters match what login looks up.
 * Where several accounts have one email in different letter case, one keeps it
 * (a live one, then one already in lower case, then the oldest) and every
 * other one gets it with a "duplicate-<id>-"
 * prefix, printed here for an admin to sort out (that account logs in again
 * once an admin gives it its own email).
 */
export class LowercaseUserEmails1798120000000 implements MigrationInterface {
    name = 'LowercaseUserEmails1798120000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        const users: { id: string; email: string; deleted: boolean }[] = await queryRunner.query(`
            SELECT id, email, deleted_at IS NOT NULL AS deleted FROM "user" ORDER BY created_at, id
        `);
        // Who keeps a shared email: a live account first, then one already in
        // lower case (it is the one that could log in), then the oldest
        const rank = (u: { email: string; deleted: boolean }) =>
            (u.deleted ? 2 : 0) + (u.email === u.email.trim().toLowerCase() ? 0 : 1);
        const ordered = users.map((u, i) => ({ u, i })).sort((a, b) => rank(a.u) - rank(b.u) || a.i - b.i).map(({ u }) => u);
        const taken = new Set<string>();
        const changes: { id: string; email: string; duplicate: boolean }[] = [];
        for (const user of ordered) {
            const email = user.email.trim().toLowerCase();
            const duplicate = taken.has(email);
            taken.add(email);
            // Within the column's 255 characters; the id alone keeps it unique
            const next = duplicate ? `duplicate-${user.id}-${email}`.slice(0, 255) : email;
            if (next !== user.email) changes.push({ id: user.id, email: next, duplicate });
        }
        // Rename the duplicates first, so a lowercased email never clashes with one still stored
        changes.sort((a, b) => Number(b.duplicate) - Number(a.duplicate));
        for (const change of changes) {
            await queryRunner.query(`UPDATE "user" SET email = $1 WHERE id = $2`, [change.email, change.id]);
            if (change.duplicate) {
                // eslint-disable-next-line no-console -- a note for whoever runs the migration
                console.warn(`LowercaseUserEmails: account ${change.id} shared its email with another in different letter case; it was given a "duplicate-" email`);
            }
        }
    }

    public async down(): Promise<void> {
        // The original letter case is not kept, and lower case still logs in.
    }

}
