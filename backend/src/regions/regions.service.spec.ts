import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  HolidaySnapshotEntity,
  MacroSnapshotEntity,
  RegionEntity,
  TouristRecordEntity,
  TrendsSnapshotEntity,
  WeatherSnapshotEntity,
} from '../database/entities';
import { RegionsService } from './regions.service';

describe('RegionsService', () => {
  let service: RegionsService;
  const repositoryMock = {
    count: jest.fn().mockResolvedValue(1),
    find: jest.fn().mockResolvedValue([]),
    upsert: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockResolvedValue(undefined),
    create: jest.fn((value) => value),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RegionsService,
        { provide: getRepositoryToken(RegionEntity), useValue: repositoryMock },
        { provide: getRepositoryToken(TouristRecordEntity), useValue: repositoryMock },
        { provide: getRepositoryToken(TrendsSnapshotEntity), useValue: repositoryMock },
        { provide: getRepositoryToken(WeatherSnapshotEntity), useValue: repositoryMock },
        { provide: getRepositoryToken(MacroSnapshotEntity), useValue: repositoryMock },
        { provide: getRepositoryToken(HolidaySnapshotEntity), useValue: repositoryMock },
      ],
    }).compile();

    service = module.get<RegionsService>(RegionsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
