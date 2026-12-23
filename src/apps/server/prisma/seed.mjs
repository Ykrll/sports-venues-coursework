import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DAY_MS = 24 * 60 * 60 * 1000;
const VENUE_TIMEZONE = process.env.VENUE_TIMEZONE || 'Europe/Minsk';

// Слоты хранятся как «настенное» время площадки в UTC-полях.
function getVenueNow(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: VENUE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const part of formatter.formatToParts(now)) {
    if (part.type !== 'literal') {
      parts[part.type] = Number(part.value);
    }
  }
  return new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  );
}

function startOfDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function atUtc(date, hours, minutes = 0) {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      hours,
      minutes,
      0,
      0
    )
  );
}

async function clearDatabase() {
  await prisma.review.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.slot.deleteMany();
  await prisma.venue.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0 && process.env.FORCE_SEED !== 'true') {
    console.log('База уже содержит данные — сидинг пропущен (FORCE_SEED=true для перезаписи).');
    return;
  }

  console.log('Очистка таблиц...');
  await clearDatabase();

  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await prisma.user.create({
    data: {
      email: 'admin@sports-venues.com',
      password: passwordHash,
      name: 'Администратор',
      phone: '+375290000001',
      role: 'ADMIN',
    },
  });

  const user1 = await prisma.user.create({
    data: {
      email: 'user@sports-venues.com',
      password: passwordHash,
      name: 'Тестовый пользователь',
      phone: '+375290000002',
      role: 'USER',
    },
  });

  const user2 = await prisma.user.create({
    data: {
      email: 'user2@sports-venues.com',
      password: passwordHash,
      name: 'Второй пользователь',
      phone: '+375290000003',
      role: 'USER',
    },
  });

  const venuesData = [
    {
      name: 'Футбольное поле «Динамо»',
      type: 'FOOTBALL',
      address: 'г. Минск, ул. Спортивная, 1',
      description:
        'Современное футбольное поле с искусственным покрытием и подогревом. Подходит для игр в любую погоду.',
      pricePerHour: 40,
      imageUrl: '/images/football.svg',
      amenities: ['Душ', 'Раздевалка', 'Парковка', 'Освещение'],
    },
    {
      name: 'Баскетбольная площадка «Арена»',
      type: 'BASKETBALL',
      address: 'г. Минск, пр-т Победителей, 20',
      description: 'Крытая баскетбольная площадка с профессиональным покрытием и высотой потолков 8 метров.',
      pricePerHour: 30,
      imageUrl: '/images/basketball.svg',
      amenities: ['Душ', 'Раздевалка', 'Кондиционер'],
    },
    {
      name: 'Теннисный корт «Северный»',
      type: 'TENNIS',
      address: 'г. Минск, ул. Северная, 12',
      description: 'Профессиональный теннисный корт с покрытием хард и освещением для вечерних тренировок.',
      pricePerHour: 50,
      imageUrl: '/images/tennis.svg',
      amenities: ['Душ', 'Раздевалка', 'Прокат ракеток', 'Парковка'],
    },
    {
      name: 'Волейбольная площадка «Олимпийская»',
      type: 'VOLLEYBALL',
      address: 'г. Минск, ул. Олимпийская, 8',
      description: 'Открытая волейбольная площадка с песчаным покрытием и трибунами для зрителей.',
      pricePerHour: 25,
      imageUrl: '/images/volleyball.svg',
      amenities: ['Раздевалка', 'Освещение', 'Питьевая вода'],
    },
    {
      name: 'Зал настольного тенниса «Ракетка»',
      type: 'TABLE_TENNIS',
      address: 'г. Минск, ул. Центральная, 5',
      description: 'Просторный зал с шестью профессиональными столами и инвентарём напрокат.',
      pricePerHour: 20,
      imageUrl: '/images/table-tennis.svg',
      amenities: ['Кондиционер', 'Прокат инвентаря', 'Раздевалка'],
    },
  ];

  const venues = [];
  for (const data of venuesData) {
    venues.push(await prisma.venue.create({ data }));
  }

  const venueNow = getVenueNow();
  const today = startOfDay(venueNow);
  const futureSlots = [];
  const currentHour = venueNow.getUTCHours();

  for (let day = 0; day < 14; day += 1) {
    const dayDate = new Date(today.getTime() + day * DAY_MS);
    // В текущие сутки создаём только слоты, которые ещё не начались.
    const firstHour = day === 0 ? Math.max(8, currentHour + 1) : 8;
    for (const venue of venues) {
      for (let hour = firstHour; hour < 22; hour += 1) {
        futureSlots.push({
          venueId: venue.id,
          startTime: atUtc(dayDate, hour),
          endTime: atUtc(dayDate, hour + 1),
          status: 'AVAILABLE',
        });
      }
    }
  }

  await prisma.slot.createMany({ data: futureSlots, skipDuplicates: true });
  console.log(`Создано слотов: ${futureSlots.length}`);

  // Прошедшие слоты и завершённые брони — чтобы у пользователей были отзывы
  const yesterday = new Date(today.getTime() - DAY_MS);
  const pastSlots = [
    {
      venueId: venues[0].id,
      startTime: atUtc(yesterday, 18),
      endTime: atUtc(yesterday, 19),
      status: 'BOOKED',
    },
    {
      venueId: venues[0].id,
      startTime: atUtc(yesterday, 19),
      endTime: atUtc(yesterday, 20),
      status: 'BOOKED',
    },
    {
      venueId: venues[1].id,
      startTime: atUtc(yesterday, 18),
      endTime: atUtc(yesterday, 19),
      status: 'BOOKED',
    },
    {
      venueId: venues[2].id,
      startTime: atUtc(yesterday, 18),
      endTime: atUtc(yesterday, 19),
      status: 'BOOKED',
    },
  ];

  const createdPastSlots = [];
  for (const data of pastSlots) {
    createdPastSlots.push(await prisma.slot.create({ data }));
  }

  const footballCompleted1 = await prisma.booking.create({
    data: {
      userId: user1.id,
      slotId: createdPastSlots[0].id,
      status: 'COMPLETED',
      basePrice: venues[0].pricePerHour,
      discountPercent: 0,
      totalPrice: venues[0].pricePerHour,
      paymentStatus: 'PAID',
      paymentId: 'mock_seed_football_1',
    },
  });

  const footballCompleted2 = await prisma.booking.create({
    data: {
      userId: user2.id,
      slotId: createdPastSlots[1].id,
      status: 'COMPLETED',
      basePrice: venues[0].pricePerHour,
      discountPercent: 0,
      totalPrice: venues[0].pricePerHour,
      paymentStatus: 'PAID',
      paymentId: 'mock_seed_football_2',
    },
  });

  const basketballCompleted = await prisma.booking.create({
    data: {
      userId: user1.id,
      slotId: createdPastSlots[2].id,
      status: 'COMPLETED',
      basePrice: venues[1].pricePerHour,
      discountPercent: 0,
      totalPrice: venues[1].pricePerHour,
      paymentStatus: 'PAID',
      paymentId: 'mock_seed_basketball_1',
    },
  });

  // Подтверждённая оплаченная бронь на прошедший слот — администратор может завершить её.
  await prisma.booking.create({
    data: {
      userId: user1.id,
      slotId: createdPastSlots[3].id,
      status: 'CONFIRMED',
      basePrice: venues[2].pricePerHour,
      discountPercent: 0,
      totalPrice: venues[2].pricePerHour,
      paymentStatus: 'PAID',
      paymentId: 'mock_seed_tennis_past',
      notes: 'Оплаченная бронь на прошедший слот (ожидает завершения)',
    },
  });

  await prisma.review.createMany({
    data: [
      {
        userId: footballCompleted1.userId,
        venueId: venues[0].id,
        rating: 5,
        comment: 'Отличное поле! Покрытие в хорошем состоянии, раздевалки чистые.',
      },
      {
        userId: footballCompleted2.userId,
        venueId: venues[0].id,
        rating: 4,
        comment: 'Хорошее место, но вечером не хватает свободных парковочных мест.',
      },
      {
        userId: basketballCompleted.userId,
        venueId: venues[1].id,
        rating: 5,
        comment: 'Идеальная площадка для баскетбола: ровный пол и хорошее освещение.',
      },
    ],
  });

  // Активный абонемент второго пользователя (скидка 10 %)
  const now = new Date();
  await prisma.subscription.create({
    data: {
      userId: user2.id,
      type: 'MONTHLY',
      discount: 10,
      price: 29,
      validFrom: new Date(now.getTime() - DAY_MS),
      validUntil: new Date(now.getTime() + 29 * DAY_MS),
      isActive: true,
    },
  });

  // Демонстрационные брони на завтра
  const tomorrow = new Date(today.getTime() + DAY_MS);
  const footballTomorrow = await prisma.slot.findUnique({
    where: {
      venueId_startTime: { venueId: venues[0].id, startTime: atUtc(tomorrow, 10) },
    },
  });
  const basketballTomorrow = await prisma.slot.findUnique({
    where: {
      venueId_startTime: { venueId: venues[1].id, startTime: atUtc(tomorrow, 11) },
    },
  });

  if (footballTomorrow) {
    await prisma.slot.update({
      where: { id: footballTomorrow.id },
      data: { status: 'BOOKED' },
    });
    await prisma.booking.create({
      data: {
        userId: user1.id,
        slotId: footballTomorrow.id,
        status: 'PENDING',
        basePrice: venues[0].pricePerHour,
        discountPercent: 0,
        totalPrice: venues[0].pricePerHour,
        paymentStatus: 'PENDING',
        notes: 'Демонстрационная бронь (ожидает оплаты)',
      },
    });
  }

  if (basketballTomorrow) {
    await prisma.slot.update({
      where: { id: basketballTomorrow.id },
      data: { status: 'BOOKED' },
    });
    await prisma.booking.create({
      data: {
        userId: user2.id,
        slotId: basketballTomorrow.id,
        status: 'CONFIRMED',
        basePrice: venues[1].pricePerHour,
        discountPercent: 10,
        totalPrice: Math.round(venues[1].pricePerHour * 0.9 * 100) / 100,
        paymentStatus: 'PAID',
        paymentId: 'mock_seed_basketball_2',
        notes: 'Демонстрационная оплаченная бронь по абонементу',
      },
    });
  }

  console.log('Сидинг завершён.');
  console.log('Тестовые учётные записи:');
  console.log(`  Администратор: ${admin.email} / password123`);
  console.log(`  Пользователь:  ${user1.email} / password123`);
  console.log(`  Пользователь:  ${user2.email} / password123 (абонемент −10 %)`);
}

main()
  .catch((error) => {
    console.error('Ошибка сидинга:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
