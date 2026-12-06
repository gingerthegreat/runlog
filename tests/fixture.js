// Synthetic two-week plan for tests. Not real training data.
export function fixture() {
  return {
    athlete: {
      easyHRCap: 150,
      timezone: 'Asia/Manila',
      raceDate: '2025-03-16',
      shoes: [{ name: 'Shoe A', startKm: 100, use: 'easy and long runs' }, { name: 'Shoe B', startKm: 50, use: 'quality runs' }],
    },
    rules: [
      'Easy and long runs stay under HR 150.',
      'Under 5 hours of sleep before a quality run: do it as an easy run instead.',
      'Shin pain 3/10 or less that eases is OK.',
      'Stress-fracture check: one pinpoint spot that hurts to press: see a doctor.',
      'Busy week priority: long run first, then quality.',
    ],
    weeks: [{ week: 1, focus: 'Base' }, { week: 2, focus: 'Build' }],
    plan: [
      { id: 'a1', week: 1, date: '2025-03-03', type: 'Strength', workout: 'Strength A', plannedKm: null },
      { id: 'a2', week: 1, date: '2025-03-04', type: 'Quality', workout: 'Intervals', plannedKm: 6 },
      { id: 'a3', week: 1, date: '2025-03-06', type: 'Long run', workout: 'Easy 10 km', plannedKm: 10 },
      { id: 'a4', week: 1, date: '2025-03-08', type: 'Easy', workout: 'Easy 5 km', plannedKm: 5 },
      { id: 'a5', week: 1, date: '2025-03-09', type: 'Optional', workout: 'Optional 4 km', plannedKm: 4 },
      { id: 'b1', week: 2, date: '2025-03-11', type: 'Quality', workout: 'Tempo', plannedKm: 8 },
      { id: 'b2', week: 2, date: '2025-03-13', type: 'Long run', workout: 'Easy 12 km', plannedKm: 12 },
      { id: 'b3', week: 2, date: '2025-03-16', type: 'Rest', workout: 'Rest', plannedKm: null },
    ],
    logs: [
      { id: 'x1', date: '2025-03-03', type: 'Strength', planId: 'a1', session: 'A' },
      { id: 'x2', date: '2025-03-04', type: 'Quality', planId: 'a2', distanceKm: 5.2, duration: '40:32', avgHR: 164, shoe: 'Shoe B' },
      { id: 'x3', date: '2025-03-06', type: 'Easy', distanceKm: 3.4, duration: '27:47', avgHR: 145, shoe: 'Shoe A' },
      { id: 'x4', date: '2025-03-07', type: 'Walk', distanceKm: 3.76, duration: '53:39' },
      { id: 'x5', date: '2025-03-08', type: 'Long run', planId: 'a3', distanceKm: 9.5, duration: '1:15:00', avgHR: 152, shoe: 'Shoe A' },
    ],
  };
}
