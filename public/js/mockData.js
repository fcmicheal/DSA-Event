export const HOLD_DURATION_MS = 10 * 60 * 1000;

export const events = [
  {
    id: 'lagos-ideas-forum',
    title: 'The Lagos Ideas Forum',
    city: 'Lagos',
    venue: 'Landmark Centre',
    startsAt: '2027-01-17T17:00:00Z',
    status: 'published',
    tiers: [
      { id: 'ideas-general', name: 'General admission', priceCents: 250000, capacity: 180, sold: 46, seatsLeft: 134 },
      { id: 'ideas-front-row', name: 'Front row', priceCents: 450000, capacity: 40, sold: 40, seatsLeft: 0 }
    ]
  },
  {
    id: 'abuja-jazz-night',
    title: 'Abuja After Hours: Jazz Night',
    city: 'Abuja',
    venue: 'The Patio, Wuse 2',
    startsAt: '2027-01-24T18:30:00Z',
    status: 'published',
    tiers: [
      { id: 'jazz-standard', name: 'Standard', priceCents: 180000, capacity: 100, sold: 28, seatsLeft: 72 },
      { id: 'jazz-vip', name: 'VIP table', priceCents: 600000, capacity: 18, sold: 9, seatsLeft: 9 }
    ]
  },
  {
    id: 'lagos-sound-garden',
    title: 'Sound Garden: Live in Lagos',
    city: 'Lagos',
    venue: 'Muri Okunola Park',
    startsAt: '2027-02-06T16:00:00Z',
    status: 'published',
    tiers: [
      { id: 'sound-general', name: 'Early bird', priceCents: 320000, capacity: 250, sold: 210, seatsLeft: 40 },
      { id: 'sound-backstage', name: 'Backstage pass', priceCents: 900000, capacity: 25, sold: 11, seatsLeft: 14 }
    ]
  },
  {
    id: 'ibadan-makers-market',
    title: 'Ibadan Makers Market',
    city: 'Ibadan',
    venue: 'Ventura Mall',
    startsAt: '2027-02-20T10:00:00Z',
    status: 'published',
    tiers: [
      { id: 'makers-entry', name: 'Day pass', priceCents: 50000, capacity: 300, sold: 87, seatsLeft: 213 }
    ]
  }
];

export const bookings = new Map();
