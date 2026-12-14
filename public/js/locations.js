export const REGION_CITIES = {
  'Lagos State': ['Ikeja', 'Lekki', 'Surulere', 'Yaba', 'Lagos Island'],
  'Federal Capital Territory (FCT)': [
    'Abuja Municipal Area Council (AMAC)', 'Gwagwalada', 'Bwari', 'Kuje', 'Kubwa',
  ],
  'Rivers State': ['Port Harcourt', 'Obio-Akpor', 'Eleme', 'Oyigbo'],
};

export function fillCityOptions(select, state, selected = '') {
  select.replaceChildren(new Option('All cities', ''));
  for (const city of REGION_CITIES[state] ?? []) select.add(new Option(city, city));
  if ([...select.options].some((option) => option.value === selected)) select.value = selected;
}
