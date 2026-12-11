import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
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
