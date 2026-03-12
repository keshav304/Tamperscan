import type { AnalysisProfile, DetectionModule, ModuleId } from './types';

export class ModuleRegistry {
  private modules = new Map<ModuleId, DetectionModule>();

  registerModule(module: DetectionModule): void {
    this.modules.set(module.id, module);
  }

  getModulesForProfile(profile: AnalysisProfile): DetectionModule[] {
    return [...this.modules.values()].filter((m) =>
      m.profiles.includes(profile)
    );
  }

  getModule(id: ModuleId): DetectionModule | undefined {
    return this.modules.get(id);
  }

  getAllModules(): DetectionModule[] {
    return [...this.modules.values()];
  }

  getModuleCount(): number {
    return this.modules.size;
  }
}

// Singleton registry
export const moduleRegistry = new ModuleRegistry();
