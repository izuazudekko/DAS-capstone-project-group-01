// Mock data. priceCents holds whole kobo (100 = N1.00), same field name as the API.
export const workshops = [
  {
    id: 'w1', title: 'Laser Cutter Prototyping', city: 'Lagos',
    venue: 'Yaba Fabrication Hub', startsAt: '2027-02-10T10:00:00Z',
    description: 'Safety orientation, vector prep, and guided acrylic/plywood cuts.',
    tiers: [
      { id: 'w1-a', name: 'Bench seat', priceCents: 800000, capacity: 10, sold: 7 },
      { id: 'w1-b', name: 'Observer', priceCents: 300000, capacity: 5, sold: 5 },
    ],
  },
  {
    id: 'w2', title: 'Arduino Robotics Bench', city: 'Abuja',
    venue: 'Wuse Hardware Lab', startsAt: '2027-02-17T09:00:00Z',
    description: 'Microcontroller wiring, sensors, and motor control.',
    tiers: [
      { id: 'w2-a', name: 'Bench seat', priceCents: 1250000, capacity: 12, sold: 4 },
    ],
  },
  {
    id: 'w3', title: 'Pottery Wheel Basics', city: 'Lagos',
    venue: 'Lekki Clay Loft', startsAt: '2027-02-24T11:00:00Z',
    description: 'Centering, pulling clay walls, and firing your first vessel.',
    tiers: [
      { id: 'w3-a', name: 'Wheel seat', priceCents: 1250000, capacity: 8, sold: 2 },
      { id: 'w3-b', name: 'Wheel seat + kiln fee', priceCents: 1550000, capacity: 8, sold: 6 },
    ],
  },
  {
    id: 'w4', title: 'Woodworking Joinery', city: 'Abuja',
    venue: 'Garki Workshop', startsAt: '2027-03-03T10:00:00Z',
    description: 'Dovetails, mortise and tenon, and clean finishing.',
    tiers: [
      { id: 'w4-a', name: 'Bench seat', priceCents: 1500000, capacity: 6, sold: 6 },
    ],
  },
];