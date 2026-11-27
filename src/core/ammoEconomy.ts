import { SlugType } from './arenaGeometry';

export class AmmoEconomy {
  readonly maxMagazine: number;
  private _standardLeadCount: number;
  private _bumperInkCount: number;
  private _activeSlugType: SlugType;

  constructor(maxMagazine = 8, standardLeadCount?: number, bumperInkCount = 0) {
    if (maxMagazine <= 0) {
      throw new RangeError('maxMagazine must be > 0');
    }
    const leadInit = standardLeadCount ?? maxMagazine;
    this.maxMagazine = maxMagazine;
    this._standardLeadCount = Math.max(0, Math.min(maxMagazine, leadInit));
    const remainingCapacity = maxMagazine - this._standardLeadCount;
    this._bumperInkCount = Math.max(0, Math.min(remainingCapacity, bumperInkCount));
    this._activeSlugType =
      this._standardLeadCount > 0 ? SlugType.StandardLead : SlugType.BumperInk;
  }

  get remainingSlugs(): number {
    return this._standardLeadCount + this._bumperInkCount;
  }

  get standardLeadCount(): number {
    return this._standardLeadCount;
  }

  get bumperInkCount(): number {
    return this._bumperInkCount;
  }

  get activeSlugType(): SlugType {
    return this._activeSlugType;
  }

  get canFire(): boolean {
    return this.remainingSlugs > 0;
  }

  getSlugCount(type: SlugType): number {
    return type === SlugType.BumperInk ? this._bumperInkCount : this._standardLeadCount;
  }

  selectSlugType(type: SlugType): boolean {
    if (this.getSlugCount(type) <= 0) return false;
    this._activeSlugType = type;
    return true;
  }

  tryConsumeWithType(): SlugType | null {
    const preferred = this._activeSlugType;
    if (this.tryConsumeSlug(preferred)) {
      if (this.getSlugCount(preferred) === 0) {
        const other =
          preferred === SlugType.StandardLead ? SlugType.BumperInk : SlugType.StandardLead;
        if (this.getSlugCount(other) > 0) {
          this._activeSlugType = other;
        }
      }
      return preferred;
    }

    const fallback =
      preferred === SlugType.StandardLead ? SlugType.BumperInk : SlugType.StandardLead;
    if (this.tryConsumeSlug(fallback)) {
      this._activeSlugType = fallback;
      return fallback;
    }

    return null;
  }

  tryConsumeSlug(type: SlugType): boolean {
    if (type === SlugType.BumperInk) {
      if (this._bumperInkCount <= 0) return false;
      this._bumperInkCount--;
      return true;
    }
    if (this._standardLeadCount <= 0) return false;
    this._standardLeadCount--;
    return true;
  }

  recoverSlugs(count: number, type: SlugType = SlugType.StandardLead): void {
    if (count <= 0) return;
    const availableSpace = this.maxMagazine - this.remainingSlugs;
    if (availableSpace <= 0) return;

    const toAdd = Math.min(availableSpace, count);
    if (type === SlugType.BumperInk) {
      this._bumperInkCount += toAdd;
    } else {
      this._standardLeadCount += toAdd;
    }
  }

  restoreCounts(
    standardLeadCount: number,
    bumperInkCount: number,
    activeSlugType: SlugType,
  ): void {
    const lead = Math.max(0, Math.min(this.maxMagazine, Math.floor(standardLeadCount)));
    const ink = Math.max(0, Math.min(this.maxMagazine - lead, Math.floor(bumperInkCount)));
    this._standardLeadCount = lead;
    this._bumperInkCount = ink;
    if (activeSlugType === SlugType.BumperInk && ink > 0) {
      this._activeSlugType = SlugType.BumperInk;
    } else if (lead > 0) {
      this._activeSlugType = SlugType.StandardLead;
    } else if (ink > 0) {
      this._activeSlugType = SlugType.BumperInk;
    } else {
      this._activeSlugType = activeSlugType;
    }
  }
}
