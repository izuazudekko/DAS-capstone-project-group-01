import { api } from '/js/api.js';
import { requireUser } from '/js/session.js';
import { REGION_CITIES, fillCityOptions } from '/js/locations.js';

const user = requireUser('organizer');
if (user) {
  const regionSelect = document.querySelector('#state');
  for (const region of Object.keys(REGION_CITIES)) regionSelect.add(new Option(region, region));
  fillCityOptions(document.querySelector('#city'), regionSelect.value);
  regionSelect.addEventListener('change', () => fillCityOptions(document.querySelector('#city'), regionSelect.value));
  const loading = document.querySelector('#loading');
  const error = document.querySelector('#error');

  function makeTierForm(buttonText, buttonClass) {
    const form = document.createElement('form');
    for (const [labelText, name, type, min] of [
      ['Category name ', 'name', 'text', undefined],
      ['Price in cents (₦25.00 = 2500) ', 'priceCents', 'number', 0],
      ['Capacity ', 'capacity', 'number', 1],
    ]) {
      const label = document.createElement('label');
      label.append(document.createTextNode(labelText));
      const input = document.createElement('input');
      input.name = name; input.type = type; input.required = true;
      if (min !== undefined) input.min = String(min);
      label.append(input); form.append(label);
    }
    const button = document.createElement('button');
    button.className = buttonClass; button.type = 'submit'; button.textContent = buttonText;
    form.append(button);
    return form;
  }

  async function run(action) {
    loading.hidden = false;
    error.textContent = '';
    try {
      await action();
      await load();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      loading.hidden = true;
    }
  }

  async function load() {
    const events = await api('/api/events/mine');
    const container = document.querySelector('#events');
    container.replaceChildren(...events.map((event) => {
      const card = document.createElement('article');
      card.className = 'card';
      const title = document.createElement('h3');
      title.textContent = event.title;
      const location = document.createElement('p');
      location.textContent = event.locations.map((place) => `${place.city}, ${place.state}${place.venue ? ` — ${place.venue}` : ''}`).join(' · ');
      const status = document.createElement('p');
      status.textContent = `Status: ${event.status}`;
      card.append(title, location, status);

      for (const place of event.locations) {
        const section = document.createElement('section');
        section.className = 'card';
        const heading = document.createElement('h4');
        heading.textContent = `${place.city}, ${place.state} — ${place.venue || 'Venue not set'}`;
        section.append(heading);
        for (const tier of place.tiers) {
          const inventory = document.createElement('p');
          inventory.textContent = `${tier.name}: ₦${(tier.priceCents / 100).toFixed(2)} · ${tier.sold} booked · ${tier.seatsLeft} seats remaining`;
          section.append(inventory);
          const editTier = makeTierForm(`Update ${tier.name}`, 'button secondary');
          editTier.elements.name.value = tier.name;
          editTier.elements.priceCents.value = tier.priceCents;
          editTier.elements.capacity.value = tier.capacity;
          editTier.addEventListener('submit', (eventSubmit) => {
            eventSubmit.preventDefault();
            const data = new FormData(editTier);
            run(() => api(`/api/ticket-tiers/${tier.id}`, { method: 'PATCH', body: {
              name: data.get('name'), priceCents: Number(data.get('priceCents')), capacity: Number(data.get('capacity')),
            } }));
          });
          section.append(editTier);
        }
        for (const booking of place.bookings ?? []) {
          const bookingLine = document.createElement('p');
          bookingLine.textContent = `Booking ${booking.reference}: ${booking.quantity} ticket(s), ${booking.status}`;
          section.append(bookingLine);
        }
        const tierForm = document.createElement('form');
        tierForm.innerHTML = `<label>Ticket category <input name="name" required></label><label>Price in cents (₦25.00 = 2500) <input name="priceCents" type="number" min="0" required></label><label>Capacity <input name="capacity" type="number" min="1" required></label><button class="button" type="submit">Add category</button>`;
        tierForm.addEventListener('submit', (eventSubmit) => {
          eventSubmit.preventDefault();
          const data = new FormData(tierForm);
          run(() => api(`/api/locations/${place.id}/tiers`, { method: 'POST', body: {
            name: data.get('name'), priceCents: Number(data.get('priceCents')), capacity: Number(data.get('capacity')),
          } }));
        });
        section.append(tierForm);
        const editLocation = document.createElement('form');
        editLocation.innerHTML = `<h4>Update location</h4><label>State/Region <select name="state" required></select></label><label>City <select name="city" required></select></label><label>Venue <input name="venue"></label><button class="button secondary" type="submit">Update location</button>`;
        const editRegion = editLocation.elements.state;
        for (const region of Object.keys(REGION_CITIES)) editRegion.add(new Option(region, region));
        editRegion.value = place.state;
        fillCityOptions(editLocation.elements.city, editRegion.value, place.city);
        editRegion.addEventListener('change', () => fillCityOptions(editLocation.elements.city, editRegion.value));
        editLocation.elements.venue.value = place.venue;
        editLocation.addEventListener('submit', (eventSubmit) => {
          eventSubmit.preventDefault();
          run(() => api(`/api/locations/${place.id}`, { method: 'PATCH', body: {
            state: editRegion.value, city: editLocation.elements.city.value, venue: editLocation.elements.venue.value,
          } }));
        });
        section.append(editLocation);
        card.append(section);
      }
      const addLocation = document.createElement('form');
      addLocation.innerHTML = `<h4>Add another location</h4><label>State/Region <select name="state" required></select></label><label>City <select name="city" required></select></label><label>Venue <input name="venue"></label><button class="button" type="submit">Add location</button>`;
      const addRegion = addLocation.elements.state;
      for (const region of Object.keys(REGION_CITIES)) addRegion.add(new Option(region, region));
      fillCityOptions(addLocation.elements.city, addRegion.value);
      addRegion.addEventListener('change', () => fillCityOptions(addLocation.elements.city, addRegion.value));
      addLocation.addEventListener('submit', (eventSubmit) => {
        eventSubmit.preventDefault();
        run(() => api(`/api/events/${event.id}/locations`, { method: 'POST', body: {
          state: addRegion.value, city: addLocation.elements.city.value, venue: addLocation.elements.venue.value,
        } }));
      });
      card.append(addLocation);

      const publish = document.createElement('button');
      publish.className = 'button';
      publish.textContent = event.status === 'published' ? 'Unpublish' : 'Publish';
      publish.addEventListener('click', () => run(() => api(
        `/api/events/${event.id}/${event.status === 'published' ? 'unpublish' : 'publish'}`,
        { method: 'POST' },
      )));
      card.append(publish);
      return card;
    }));
  }

  document.querySelector('#event-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const startsAt = new Date(document.querySelector('#startsAt').value).toISOString();
    run(() => api('/api/events', {
      method: 'POST',
      body: {
        title: document.querySelector('#title').value,
        city: document.querySelector('#city').value,
        state: regionSelect.value,
        venue: document.querySelector('#venue').value,
        description: document.querySelector('#description').value,
        startsAt,
      },
    }));
  });
  load().catch((err) => { error.textContent = err.message; });
}
