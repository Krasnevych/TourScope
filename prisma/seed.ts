import { PrismaClient } from '@prisma/client'
import { isMartialLawGapMonth, OBLASTS } from '../backend/src/common/tourcast.constants'

const prisma = new PrismaClient()

function tourismValue(regionIndex: number, year: number, month: number): number {
  const base = 7800 + (regionIndex + 1) * 570 + (OBLASTS[regionIndex].id === 'lviv' ? 8000 : 0)
  const seasonal = [0.74, 0.78, 0.88, 0.96, 1.1, 1.27, 1.45, 1.42, 1.16, 1.02, 0.9, 0.82][month - 1]
  const trend = 1 + (year - 2015) * 0.055
  const postWarAdjustment = year >= 2023 ? 0.86 : 1
  return Math.round(base * seasonal * trend * postWarAdjustment)
}

async function main(): Promise<void> {
  for (const region of OBLASTS) {
    await prisma.region.upsert({
      where: { id: region.id },
      update: {
        nameUk: region.nameUk,
        nameEn: region.nameEn,
        capitalCity: region.capitalCity,
        latitude: region.latitude,
        longitude: region.longitude,
        isActive: true,
      },
      create: {
        id: region.id,
        nameUk: region.nameUk,
        nameEn: region.nameEn,
        capitalCity: region.capitalCity,
        latitude: region.latitude,
        longitude: region.longitude,
        isActive: true,
      },
    })
  }

  for (const [regionIndex, region] of OBLASTS.entries()) {
    for (let year = 2015; year <= 2025; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        const isGap = isMartialLawGapMonth(year, month)
        const guestsTotal = isGap ? null : tourismValue(regionIndex, year, month)
        await prisma.guestRecord.upsert({
          where: {
            regionId_year_month: {
              regionId: region.id,
              year,
              month,
            },
          },
          update: {
            guestsTotal,
            guestsForeign: guestsTotal === null ? null : Math.round(guestsTotal * 0.18),
            nightsTotal: guestsTotal === null ? null : Math.round(guestsTotal * 2.55),
            bedPlaces: guestsTotal === null ? null : Math.round(guestsTotal * 0.38),
            isMartialLawGap: isGap,
          },
          create: {
            regionId: region.id,
            year,
            month,
            guestsTotal,
            guestsForeign: guestsTotal === null ? null : Math.round(guestsTotal * 0.18),
            nightsTotal: guestsTotal === null ? null : Math.round(guestsTotal * 2.55),
            bedPlaces: guestsTotal === null ? null : Math.round(guestsTotal * 0.38),
            isMartialLawGap: isGap,
          },
        })
      }
    }
  }
}

main()
  .finally(async () => {
    await prisma.$disconnect()
  })
  .catch(async (error) => {
    await prisma.$disconnect()
    throw error
  })
