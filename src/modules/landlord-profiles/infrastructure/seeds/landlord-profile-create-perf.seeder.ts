import type { DataSource } from 'typeorm';
import type { Seeder } from 'typeorm-extension';
import { perfSeedTable } from 'config/perf-seed/perf-seed-runtime';

export class LandlordProfileCreatePerfSeeder implements Seeder {
  async run(dataSource: DataSource): Promise<void> {
    await perfSeedTable(dataSource, 'landlord_profiles');
  }
}
