import { Test, TestingModule } from '@nestjs/testing';
import { RegionsController } from './regions.controller';
import { RegionsService } from './regions.service';

describe('RegionsController', () => {
  let controller: RegionsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RegionsController],
      providers: [
        {
          provide: RegionsService,
          useValue: {
            findAll: jest.fn().mockReturnValue([]),
            findOne: jest.fn(),
            getMetric: jest.fn(),
            getWeather: jest.fn(),
            getMacro: jest.fn(),
            getTrends: jest.fn(),
            compare: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<RegionsController>(RegionsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
