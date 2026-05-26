import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm'
import { randomUUID } from 'crypto'

function assignId(entity: { id?: string }): void {
  if (!entity.id) {
    entity.id = randomUUID()
  }
}

@Entity({ name: 'users' })
export class UserEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'text', unique: true })
  email!: string

  @Column({ type: 'text' })
  passwordHash!: string

  @Column({ type: 'text', default: 'FlowTrip User' })
  name!: string

  @Column({ type: 'text', nullable: true })
  firstName!: string | null

  @Column({ type: 'text', nullable: true })
  lastName!: string | null

  @Column({ type: 'text', nullable: true })
  title!: string | null

  @Column({ type: 'text', nullable: true })
  avatarUrl!: string | null

  @Column({ type: 'text', nullable: true })
  preferredTheme!: 'white' | 'dark' | null

  @Column({ type: 'text', nullable: true })
  selectedRegion!: string | null

  @Column({ type: 'text', nullable: true })
  dateRangeStart!: string | null

  @Column({ type: 'text', nullable: true })
  dateRangeEnd!: string | null

  @Column({ type: 'jsonb', nullable: true })
  reportSettings!: Record<string, unknown> | null

  @Column({ type: 'text', default: 'VIEWER' })
  role!: 'ADMIN' | 'ANALYST' | 'VIEWER'

  @Column({ type: 'boolean', default: true })
  isActive!: boolean

  @Column({ type: 'integer', default: 0 })
  loginAttempts!: number

  @Column({ type: 'timestamp', nullable: true })
  lockedUntil!: Date | null

  @Column({ type: 'timestamp', nullable: true })
  lastFailedLoginAt!: Date | null

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date

  @Column({ type: 'text', nullable: true })
  refreshToken!: string | null

  @OneToMany(() => SavedReportEntity, (report) => report.user)
  savedReports!: SavedReportEntity[]

  @BeforeInsert()
  setId(): void {
    assignId(this)
  }
}

@Entity({ name: 'saved_reports' })
export class SavedReportEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'text' })
  userId!: string

  @Column({ type: 'text' })
  title!: string

  @Column({ type: 'text' })
  format!: 'pdf' | 'xlsx'

  @Column({ type: 'text' })
  period!: string

  @Column({ type: 'text' })
  regionId!: string

  @Column({ type: 'text' })
  regionName!: string

  @Column({ type: 'jsonb', default: () => "'[]'" })
  rows!: unknown[]

  @Column({ type: 'jsonb', default: () => "'[]'" })
  metrics!: unknown[]

  @Column({ type: 'jsonb', default: () => "'[]'" })
  insights!: unknown[]

  @Column({ type: 'jsonb', default: () => "'[]'" })
  sections!: string[]

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date

  @ManyToOne(() => UserEntity, (user) => user.savedReports, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: UserEntity

  @BeforeInsert()
  setId(): void {
    assignId(this)
  }
}

@Entity({ name: 'regions' })
export class RegionEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'text', unique: true })
  code!: string

  @Column({ type: 'text' })
  name!: string

  @Column({ type: 'text' })
  nameUk!: string

  @Column({ type: 'double precision' })
  area!: number

  @Column({ type: 'integer' })
  population!: number

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @OneToMany(() => TouristRecordEntity, (record) => record.region)
  touristRecords!: TouristRecordEntity[]

  @OneToMany(() => TrendsSnapshotEntity, (snapshot) => snapshot.region)
  trendsSnapshots!: TrendsSnapshotEntity[]

  @OneToMany(() => WeatherSnapshotEntity, (snapshot) => snapshot.region)
  weatherSnapshots!: WeatherSnapshotEntity[]

  @BeforeInsert()
  setId(): void {
    assignId(this)
  }
}

@Entity({ name: 'tourist_records' })
export class TouristRecordEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'text' })
  regionCode!: string

  @Column({ type: 'timestamp' })
  date!: Date

  @Column({ type: 'integer' })
  arrivals!: number

  @Column({ type: 'integer', nullable: true })
  nights!: number | null

  @Column({ type: 'integer', nullable: true })
  foreigners!: number | null

  @Column({ type: 'double precision', nullable: true })
  revenue!: number | null

  @Column({ type: 'text' })
  source!: string

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @ManyToOne(() => RegionEntity, (region) => region.touristRecords, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'regionCode', referencedColumnName: 'code' })
  region!: RegionEntity

  @BeforeInsert()
  setId(): void {
    assignId(this)
  }
}

@Entity({ name: 'trends_snapshots' })
export class TrendsSnapshotEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'text' })
  regionCode!: string

  @Column({ type: 'text' })
  metric!: string

  @Column({ type: 'timestamp' })
  snapshotDate!: Date

  @Column({ type: 'jsonb' })
  jsonData!: Record<string, unknown>

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @ManyToOne(() => RegionEntity, (region) => region.trendsSnapshots, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'regionCode', referencedColumnName: 'code' })
  region!: RegionEntity

  @BeforeInsert()
  setId(): void {
    assignId(this)
  }
}

@Unique(['regionCode', 'date'])
@Entity({ name: 'weather_snapshots' })
export class WeatherSnapshotEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'text' })
  regionCode!: string

  @Column({ type: 'timestamp' })
  date!: Date

  @Column({ type: 'double precision', nullable: true })
  tempMin!: number | null

  @Column({ type: 'double precision', nullable: true })
  tempMax!: number | null

  // Mean temperature from Open-Meteo temperature_2m_mean (monthly aggregation)
  @Column({ type: 'double precision', nullable: true })
  tempAvg!: number | null

  // Monthly precipitation total in mm from Open-Meteo precipitation_sum
  @Column({ type: 'double precision', nullable: true })
  precipitation!: number | null

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @ManyToOne(() => RegionEntity, (region) => region.weatherSnapshots, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'regionCode', referencedColumnName: 'code' })
  region!: RegionEntity

  @BeforeInsert()
  setId(): void {
    assignId(this)
  }
}

@Unique(['indicator', 'date'])
@Entity({ name: 'macro_snapshots' })
export class MacroSnapshotEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'text' })
  indicator!: string

  @Column({ type: 'timestamp' })
  date!: Date

  @Column({ type: 'double precision' })
  value!: number

  @Column({ type: 'text' })
  unit!: string

  @Column({ type: 'text' })
  source!: string

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @BeforeInsert()
  setId(): void {
    assignId(this)
  }
}

@Unique(['year', 'month'])
@Entity({ name: 'holiday_snapshots' })
export class HolidaySnapshotEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string

  @Column({ type: 'integer' })
  year!: number

  @Column({ type: 'integer' })
  month!: number

  @Column({ type: 'boolean', default: true })
  isPublicHolidayMonth!: boolean

  @Column({ type: 'text' })
  source!: string

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date

  @BeforeInsert()
  setId(): void {
    if (!this.id) {
      this.id = `${this.year}:${this.month}`
    }
  }
}
