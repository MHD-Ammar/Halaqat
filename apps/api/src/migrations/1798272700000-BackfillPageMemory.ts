import { MigrationInterface, QueryRunner } from "typeorm";

import { PageReview, replayPage } from "../memory/page-memory-rules";

/**
 * Data backfill: fills page_memory from the recitations a database already
 * has, the same way `pnpm memory:rebuild` does, so the due review and the
 * stability map work straight after the upgrade. One student at a time.
 */
export class BackfillPageMemory1798272700000 implements MigrationInterface {
    name = 'BackfillPageMemory1798272700000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        const students: Array<{ student_id: string }> = await queryRunner.query(
            `SELECT DISTINCT student_id FROM recitation WHERE deleted_at IS NULL`,
        );
        for (const { student_id: studentId } of students) {
            const rows: Array<{ mosque_id: string; page_number: number; quality: string; mistakes_count: number; created_at: Date }> =
                await queryRunner.query(
                    `SELECT mosque_id, page_number, quality, mistakes_count, created_at FROM recitation
                     WHERE student_id = $1 AND deleted_at IS NULL ORDER BY created_at`,
                    [studentId],
                );
            const byPage = new Map<number, PageReview[]>();
            for (const r of rows) {
                const list = byPage.get(r.page_number) ?? [];
                list.push({ quality: r.quality, mistakesCount: r.mistakes_count, recitedAt: new Date(r.created_at) });
                byPage.set(r.page_number, list);
            }
            const mosqueId = rows[0]!.mosque_id;
            for (const [page, list] of byPage) {
                const s = replayPage(list);
                if (!s) continue;
                await queryRunner.query(
                    `INSERT INTO page_memory (student_id, page, mosque_id, stability, difficulty, state, reps, lapses, last_review, learned)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                     ON CONFLICT (student_id, page) DO NOTHING`,
                    [studentId, page, mosqueId, s.stability, s.difficulty, s.state, s.reps, s.lapses, s.lastReview, s.learned],
                );
            }
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM page_memory`);
    }

}
