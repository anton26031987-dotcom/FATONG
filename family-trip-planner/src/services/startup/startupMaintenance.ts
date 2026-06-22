import type { AppRepository } from "@/services/storage/repositories";

export async function runStartupMaintenance(repository: AppRepository, now = new Date().toISOString()): Promise<void> {
  await repository.cleanupExpiredAccountDeletions(now);
}
