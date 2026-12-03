import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveIdentityPayoutStorage1796308941000 implements MigrationInterface {
  name = 'RemoveIdentityPayoutStorage1796308941000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "landlord_profiles" DROP CONSTRAINT "FK_fc736077162f3ea608be1cddf1d"`,
    );
    await queryRunner.query(`DROP TABLE "landlord_profiles"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "landlord_profiles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "is_deleted" boolean NOT NULL DEFAULT false, "user_id" uuid NOT NULL, "bank_code" character varying(20), "account_number" character varying(20), "account_name" character varying(254), CONSTRAINT "UQ_fc736077162f3ea608be1cddf1d" UNIQUE ("user_id"), CONSTRAINT "REL_fc736077162f3ea608be1cddf1" UNIQUE ("user_id"), CONSTRAINT "PK_4df6a787a0c29560589a4afe9eb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "landlord_profiles" ADD CONSTRAINT "FK_fc736077162f3ea608be1cddf1d" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
